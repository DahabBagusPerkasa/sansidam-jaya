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
};

export type NewsInput = Omit<NewsRecord, "id" | "created_at" | "mediaUrl">;

export type NewsMedia = {
  path: string;
  url: string;
  contentType: string;
  size: number | null;
};
