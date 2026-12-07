import { supabaseServiceFetch } from "./admin-auth";
import { getStorageObjectPath, getStoragePublicUrl } from "./storage-media";
import { MAX_HOMEPAGE_GALLERY_ITEMS } from "./content-limits";
import {
  encodeMediaPaths,
  getMediaContentType,
  readStoredMediaPaths,
  type MediaAsset,
} from "./media-assets";
export { MAX_HOMEPAGE_GALLERY_ITEMS } from "./content-limits";

export type VisualCollection = "galeri" | "hero";

export type VisualContentRecord = {
  id: number;
  assetPath: string;
  assetPaths: string[];
  mediaItems: MediaAsset[];
  mediaUrl: string;
  created_at: string;
  name: string | null;
  show: boolean;
};

export type VisualContentMetadata = {
  name?: string;
  show?: boolean;
};

export class HomepageGalleryLimitError extends Error {
  constructor() {
    super(
      `Maksimal ${MAX_HOMEPAGE_GALLERY_ITEMS} galeri dapat ditampilkan di beranda.`
    );
    this.name = "HomepageGalleryLimitError";
  }
}

const COLLECTIONS: Record<
  VisualCollection,
  { table: string; column: string; bucket: string }
> = {
  galeri: { table: "galeri", column: "konten", bucket: "konten-galeri" },
  hero: { table: "hero", column: "hero", bucket: "hero" },
};

const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp"]);

export function getVisualCollection(value: string): VisualCollection | null {
  return value === "galeri" || value === "hero" ? value : null;
}

export function getVisualBucket(collection: VisualCollection): string {
  return COLLECTIONS[collection].bucket;
}

export function getVisualAssetPath(
  value: unknown,
  collection: VisualCollection
): string | null {
  if (typeof value !== "string") return null;
  const config = COLLECTIONS[collection];
  const path = getStorageObjectPath(value, config.bucket);
  if (!path) return null;

  const extension = path.split(".").pop()?.toLowerCase();
  if (!extension) return null;
  if (collection === "hero") {
    return ["png", "jpg", "jpeg"].includes(extension) ? path : null;
  }
  return IMAGE_EXTENSIONS.has(extension) || extension === "mp4" ? path : null;
}

export function getVisualAssetPaths(
  value: string | null,
  collection: VisualCollection
): string[] {
  return readStoredMediaPaths(value, (path) =>
    typeof path === "string" ? getStoredVisualAssetPath(path, collection) : null
  );
}

function getStoredVisualAssetPath(
  value: string,
  collection: VisualCollection
): string | null {
  const config = COLLECTIONS[collection];
  const path = getStorageObjectPath(value, config.bucket);
  if (!path) return null;
  const extension = path.split(".").pop()?.toLowerCase();
  return extension &&
    (IMAGE_EXTENSIONS.has(extension) || extension === "mp4")
    ? path
    : null;
}

export function getVisualContentMetadata(
  value: unknown,
  collection: VisualCollection
): VisualContentMetadata | null {
  if (collection === "hero") return {};
  if (typeof value !== "object" || value === null) return null;

  const record = value as Record<string, unknown>;
  const name = typeof record.name === "string" ? record.name.trim() : "";
  if (!name || typeof record.show !== "boolean") return null;

  return { name, show: record.show };
}

function isVisualRow(
  value: unknown,
  collection: VisualCollection
): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "number" &&
    Number.isSafeInteger(record.id) &&
    record.id > 0 &&
    typeof record[COLLECTIONS[collection].column] === "string" &&
    typeof record.created_at === "string" &&
    (collection !== "galeri" ||
      ((record.nama === null || typeof record.nama === "string") &&
        (record.show === null || typeof record.show === "boolean")))
  );
}

function toVisualContentRecord(
  row: Record<string, unknown>,
  collection: VisualCollection
): VisualContentRecord {
  const config = COLLECTIONS[collection];
  const assetPaths = getVisualAssetPaths(
    row[config.column] as string,
    collection
  );
  const mediaItems = assetPaths.flatMap((path) => {
    const url = getStoragePublicUrl(path, config.bucket);
    return url ? [{ path, url, contentType: getMediaContentType(path) }] : [];
  });
  const assetPath = assetPaths[0];
  const mediaUrl = mediaItems[0]?.url;
  if (!assetPath || !mediaUrl) {
    throw new Error(`Invalid ${collection} media path in Supabase.`);
  }

  return {
    id: row.id as number,
    assetPath,
    assetPaths,
    mediaItems,
    mediaUrl,
    created_at: row.created_at as string,
    name:
      collection === "galeri" && typeof row.nama === "string"
        ? row.nama
        : null,
    show: collection !== "galeri" || row.show !== false,
  };
}

function getSelectFields(collection: VisualCollection): string {
  const config = COLLECTIONS[collection];
  return collection === "galeri"
    ? `id,${config.column},nama,show,created_at`
    : `id,${config.column},created_at`;
}

async function ensureHomepageGalleryCapacity(excludeId?: number): Promise<void> {
  const query = new URLSearchParams({
    select: "id",
    show: "eq.true",
    limit: String(MAX_HOMEPAGE_GALLERY_ITEMS + 1),
  });
  const response = await supabaseServiceFetch(`galeri?${query.toString()}`);
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `Could not check homepage gallery limit (HTTP ${response.status})${details ? `: ${details}` : ""}`
    );
  }

  const rows: unknown = await response.json();
  if (
    !Array.isArray(rows) ||
    !rows.every(
      (row) =>
        typeof row === "object" &&
        row !== null &&
        "id" in row &&
        typeof row.id === "number"
    )
  ) {
    throw new Error("Supabase returned invalid homepage gallery data.");
  }
  if (
    rows.filter((row) => row.id !== excludeId).length >=
    MAX_HOMEPAGE_GALLERY_ITEMS
  ) {
    throw new HomepageGalleryLimitError();
  }
}

export async function listVisualContent(
  collection: VisualCollection
): Promise<VisualContentRecord[]> {
  const config = COLLECTIONS[collection];
  const query = new URLSearchParams({
    select: getSelectFields(collection),
    order: "created_at.desc",
    limit: "1000",
  });
  const response = await supabaseServiceFetch(
    `${config.table}?${query.toString()}`
  );
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `Could not load public.${config.table} (HTTP ${response.status})${details ? `: ${details}` : ""}`
    );
  }

  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || !rows.every((row) => isVisualRow(row, collection))) {
    throw new Error(`Supabase returned invalid public.${config.table} data.`);
  }

  return rows.map((row) => toVisualContentRecord(row, collection));
}

export async function createVisualContent(
  collection: VisualCollection,
  assetPaths: string[],
  metadata: VisualContentMetadata = {}
): Promise<VisualContentRecord> {
  if (collection === "galeri" && metadata.show) {
    await ensureHomepageGalleryCapacity();
  }
  const config = COLLECTIONS[collection];
  const body: Record<string, string | boolean> = {
    [config.column]: encodeMediaPaths(assetPaths) ?? "",
  };
  if (collection === "galeri") {
    body.nama = metadata.name ?? "";
    body.show = metadata.show ?? true;
  }
  const response = await supabaseServiceFetch(config.table, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `Could not create public.${config.table} (HTTP ${response.status})${details ? `: ${details}` : ""}`
    );
  }

  const rows: unknown = await response.json();
  if (
    !Array.isArray(rows) ||
    rows.length !== 1 ||
    !isVisualRow(rows[0], collection)
  ) {
    throw new Error(`Supabase returned invalid data after creating ${collection}.`);
  }
  return toVisualContentRecord(rows[0], collection);
}

export async function updateVisualContent(
  collection: VisualCollection,
  id: number,
  assetPaths: string[],
  metadata: VisualContentMetadata = {}
): Promise<VisualContentRecord | null> {
  if (collection === "galeri" && metadata.show) {
    await ensureHomepageGalleryCapacity(id);
  }
  const config = COLLECTIONS[collection];
  const query = new URLSearchParams({
    id: `eq.${id}`,
    select: getSelectFields(collection),
  });
  const body: Record<string, string | boolean> = {
    [config.column]: encodeMediaPaths(assetPaths) ?? "",
  };
  if (collection === "galeri") {
    body.nama = metadata.name ?? "";
    body.show = metadata.show ?? true;
  }
  const response = await supabaseServiceFetch(
    `${config.table}?${query.toString()}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify(body),
    }
  );
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `Could not update public.${config.table} (HTTP ${response.status})${details ? `: ${details}` : ""}`
    );
  }

  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) {
    throw new Error(`Supabase returned invalid data after updating ${collection}.`);
  }
  if (rows.length === 0) return null;
  if (rows.length !== 1 || !isVisualRow(rows[0], collection)) {
    throw new Error(`Supabase returned invalid data after updating ${collection}.`);
  }
  return toVisualContentRecord(rows[0], collection);
}

export async function deleteVisualContent(
  collection: VisualCollection,
  id: number
): Promise<boolean> {
  const config = COLLECTIONS[collection];
  const query = new URLSearchParams({ id: `eq.${id}`, select: "id" });
  const response = await supabaseServiceFetch(
    `${config.table}?${query.toString()}`,
    {
      method: "DELETE",
      headers: { Prefer: "return=representation" },
    }
  );
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `Could not delete public.${config.table} (HTTP ${response.status})${details ? `: ${details}` : ""}`
    );
  }

  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) {
    throw new Error(`Supabase returned invalid data after deleting ${collection}.`);
  }
  return rows.length === 1;
}
