import { supabaseServiceFetch } from "./admin-auth";
import { getStorageObjectPath, getStoragePublicUrl } from "./storage-media";

export type SocialMediaRecord = {
  id: number;
  link: string;
  iconPath: string;
  iconUrl: string;
};

const TABLE = "media_sosial";
const BUCKET = "media-sosial";
const SELECT = "id,link,icon";
const ALLOWED_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp"]);

export function getSocialMediaIconPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const path = getStorageObjectPath(value, BUCKET);
  if (!path) return null;
  const extension = path.split(".").pop()?.toLowerCase();
  return extension && ALLOWED_EXTENSIONS.has(extension) ? path : null;
}

function isSocialMediaRow(
  value: unknown
): value is { id: number; link: string; icon: string } {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "number" &&
    Number.isSafeInteger(row.id) &&
    row.id > 0 &&
    typeof row.link === "string" &&
    typeof row.icon === "string"
  );
}

function toSocialMediaRecord(
  row: { id: number; link: string; icon: string }
): SocialMediaRecord {
  const iconPath = getSocialMediaIconPath(row.icon);
  const iconUrl = iconPath ? getStoragePublicUrl(iconPath, BUCKET) : null;
  if (!iconPath || !iconUrl) {
    throw new Error("Supabase returned an invalid social media icon path.");
  }
  return { id: row.id, link: row.link, iconPath, iconUrl };
}

export function validateSocialMediaInput(
  value: unknown
): { ok: true; input: { link: string; icon: string } } | { ok: false; error: string } {
  if (typeof value !== "object" || value === null) {
    return { ok: false, error: "Data media sosial tidak valid." };
  }
  const record = value as Record<string, unknown>;
  const link = typeof record.link === "string" ? record.link.trim() : "";
  const icon = getSocialMediaIconPath(record.icon);
  let parsedLink: URL;
  try {
    parsedLink = new URL(link);
  } catch {
    return { ok: false, error: "Masukkan tautan media sosial yang valid." };
  }
  if (!["http:", "https:"].includes(parsedLink.protocol)) {
    return { ok: false, error: "Tautan harus menggunakan HTTP atau HTTPS." };
  }
  if (!icon) {
    return { ok: false, error: "Pilih ikon dari bucket media-sosial." };
  }
  return { ok: true, input: { link: parsedLink.toString(), icon } };
}

export async function listSocialMedia(): Promise<SocialMediaRecord[]> {
  const query = new URLSearchParams({
    select: SELECT,
    order: "id.asc",
    limit: "100",
  });
  const response = await supabaseServiceFetch(`${TABLE}?${query.toString()}`);
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `Could not load public.${TABLE} (HTTP ${response.status})${details ? `: ${details}` : ""}`
    );
  }
  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || !rows.every(isSocialMediaRow)) {
    throw new Error(`Supabase returned invalid public.${TABLE} data.`);
  }
  return rows.map(toSocialMediaRecord);
}

export async function createSocialMedia(input: {
  link: string;
  icon: string;
}): Promise<SocialMediaRecord> {
  const response = await supabaseServiceFetch(TABLE, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `Could not create public.${TABLE} (HTTP ${response.status})${details ? `: ${details}` : ""}`
    );
  }
  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || rows.length !== 1 || !isSocialMediaRow(rows[0])) {
    throw new Error("Supabase returned invalid data after creating social media.");
  }
  return toSocialMediaRecord(rows[0]);
}

export async function updateSocialMedia(
  id: number,
  input: { link: string; icon: string }
): Promise<SocialMediaRecord | null> {
  const query = new URLSearchParams({ id: `eq.${id}`, select: SELECT });
  const response = await supabaseServiceFetch(`${TABLE}?${query.toString()}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `Could not update public.${TABLE} (HTTP ${response.status})${details ? `: ${details}` : ""}`
    );
  }
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) {
    throw new Error("Supabase returned invalid data after updating social media.");
  }
  if (rows.length === 0) return null;
  if (rows.length !== 1 || !isSocialMediaRow(rows[0])) {
    throw new Error("Supabase returned invalid data after updating social media.");
  }
  return toSocialMediaRecord(rows[0]);
}

export async function deleteSocialMedia(id: number): Promise<boolean> {
  const query = new URLSearchParams({ id: `eq.${id}`, select: "id" });
  const response = await supabaseServiceFetch(`${TABLE}?${query.toString()}`, {
    method: "DELETE",
    headers: { Prefer: "return=representation" },
  });
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `Could not delete public.${TABLE} (HTTP ${response.status})${details ? `: ${details}` : ""}`
    );
  }
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) {
    throw new Error("Supabase returned invalid data after deleting social media.");
  }
  return rows.length === 1;
}
