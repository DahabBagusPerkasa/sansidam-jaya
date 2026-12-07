import type { MediaAsset } from "./media-assets";

export type NewsRecord = {
  id: number;
  konten: string | null;
  judul: string;
  tanggal_berita: string;
  isi: string;
  kategori: string;
  badge: string | null;
  show: boolean;
  created_at: string;
  mediaUrl: string | null;
  mediaPaths: string[];
  mediaItems: MediaAsset[];
};

export type NewsInput = Omit<
  NewsRecord,
  "id" | "created_at" | "mediaUrl" | "mediaItems"
>;

export type NewsMedia = {
  path: string;
  url: string;
  contentType: string;
  size: number | null;
};
