"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { NewsInput, NewsMedia, NewsRecord } from "@/lib/news-types";
import type { ActionPopupNotice } from "./action-popup";
import styles from "./news-manager.module.css";

type NewsForm = NewsInput;
type EditorState = { mode: "create" } | { mode: "edit"; item: NewsRecord };

const EMPTY_FORM: NewsForm = {
  konten: null,
  judul: "",
  tanggal_berita: "",
  isi: "",
  kategori: "",
  badge: null,
  show: false,
};

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

function isVideo(media: NewsMedia | NewsRecord): boolean {
  const type = "contentType" in media ? media.contentType : null;
  const mediaUrl = "mediaUrl" in media ? media.mediaUrl : media.url;
  return type === "video/mp4" || /\.mp4(?:$|\?)/i.test(mediaUrl || "");
}

type LoadDataResult =
  | { ok: true }
  | { ok: false; error: string }
  | { ok: false; sessionEnded: true };

async function readJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

export default function NewsManager({
  showPopup,
  onSessionEnded,
}: {
  showPopup: (notice: ActionPopupNotice) => void;
  onSessionEnded: () => void;
}) {
  const [news, setNews] = useState<NewsRecord[]>([]);
  const [media, setMedia] = useState<NewsMedia[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [form, setForm] = useState<NewsForm>(EMPTY_FORM);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const sortedNews = useMemo(
    () =>
      [...news].sort(
        (a, b) =>
          b.tanggal_berita.localeCompare(a.tanggal_berita) ||
          b.created_at.localeCompare(a.created_at)
      ),
    [news]
  );

  const loadData = useCallback(async (): Promise<LoadDataResult> => {
    setLoadError("");
    try {
      const [newsResponse, mediaResponse] = await Promise.all([
        fetch("/api/admin/news", { cache: "no-store" }),
        fetch("/api/admin/news/media", { cache: "no-store" }),
      ]);
      if (newsResponse.status === 401 || mediaResponse.status === 401) {
        onSessionEnded();
        return { ok: false, sessionEnded: true };
      }

      const [newsResult, mediaResult] = await Promise.all([
        readJson<{ news?: NewsRecord[]; error?: string }>(newsResponse),
        readJson<{ media?: NewsMedia[]; error?: string }>(mediaResponse),
      ]);
      if (!newsResponse.ok || !Array.isArray(newsResult.news)) {
        throw new Error(newsResult.error || "Gagal memuat daftar berita.");
      }
      if (!mediaResponse.ok || !Array.isArray(mediaResult.media)) {
        throw new Error(mediaResult.error || "Gagal memuat media bucket.");
      }

      setNews(newsResult.news);
      setMedia(mediaResult.media);
      return { ok: true };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Gagal memuat data berita.";
      setLoadError(message);
      showPopup({
        kind: "error",
        title: "Daftar berita belum dimuat",
        message,
      });
      return { ok: false, error: message };
    } finally {
      setIsLoading(false);
    }
  }, [onSessionEnded, showPopup]);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  const openCreate = () => {
    setEditor({ mode: "create" });
    setForm({ ...EMPTY_FORM, tanggal_berita: new Date().toISOString().slice(0, 10) });
    setSelectedFile(null);
  };

  const openEdit = (item: NewsRecord) => {
    setEditor({ mode: "edit", item });
    setForm({
      konten: item.konten,
      judul: item.judul,
      tanggal_berita: item.tanggal_berita,
      isi: item.isi,
      kategori: item.kategori,
      badge: item.badge,
      show: item.show,
    });
    setSelectedFile(null);
  };

  const closeEditor = () => {
    if (isSaving) return;
    setEditor(null);
    setSelectedFile(null);
  };

  const saveNews = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editor) return;

    setIsSaving(true);
    try {
      let konten = form.konten;
      if (selectedFile) {
        const upload = new FormData();
        upload.set("file", selectedFile);
        const uploadResponse = await fetch("/api/admin/news/media", {
          method: "POST",
          body: upload,
        });
        if (uploadResponse.status === 401) {
          onSessionEnded();
          return;
        }
        const uploadResult = await readJson<{
          path?: string;
          error?: string;
          url?: string | null;
          contentType?: string;
        }>(uploadResponse);
        if (!uploadResponse.ok || !uploadResult.path) {
          throw new Error(uploadResult.error || "Media belum dapat diunggah.");
        }
        konten = uploadResult.path;
        if (uploadResult.url && uploadResult.contentType) {
          setMedia((current) => [
            {
              path: uploadResult.path!,
              url: uploadResult.url!,
              contentType: uploadResult.contentType!,
              size: selectedFile.size,
            },
            ...current.filter((item) => item.path !== uploadResult.path),
          ]);
        }
      }

      const payload: NewsInput = {
        ...form,
        konten: konten || null,
        badge: form.badge?.trim() || null,
      };
      const isEdit = editor.mode === "edit";
      const response = await fetch(
        isEdit ? `/api/admin/news/${editor.item.id}` : "/api/admin/news",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      if (response.status === 401) {
        onSessionEnded();
        return;
      }
      const result = await readJson<{ news?: NewsRecord; error?: string }>(
        response
      );
      if (!response.ok || !result.news) {
        throw new Error(result.error || "Berita belum dapat disimpan.");
      }

      setNews((current) =>
        isEdit
          ? current.map((item) =>
              item.id === result.news!.id ? result.news! : item
            )
          : [result.news!, ...current]
      );
      setEditor(null);
      setSelectedFile(null);
      showPopup({
        kind: "success",
        title: isEdit ? "Berita diperbarui" : "Berita ditambahkan",
        message: isEdit
          ? `“${result.news.judul}” berhasil diperbarui.`
          : `“${result.news.judul}” berhasil ditambahkan.`,
      });
    } catch (error) {
      showPopup({
        kind: "error",
        title: "Berita belum tersimpan",
        message:
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan saat menyimpan berita.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const deleteNewsItem = async (item: NewsRecord) => {
    setDeletingId(item.id);
    try {
      const response = await fetch(`/api/admin/news/${item.id}`, {
        method: "DELETE",
      });
      if (response.status === 401) {
        onSessionEnded();
        return;
      }
      const result = await readJson<{ error?: string }>(response);
      if (!response.ok) {
        throw new Error(result.error || "Berita belum dapat dihapus.");
      }

      setNews((current) => current.filter((entry) => entry.id !== item.id));
      showPopup({
        kind: "success",
        title: "Berita dihapus",
        message: `“${item.judul}” berhasil dihapus. File media di bucket tetap tersimpan.`,
      });
    } catch (error) {
      showPopup({
        kind: "error",
        title: "Berita belum dihapus",
        message:
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan saat menghapus berita.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const confirmDelete = (item: NewsRecord) => {
    showPopup({
      kind: "confirm",
      title: "Hapus berita ini?",
      message: `Berita “${item.judul}” akan dihapus dari daftar. File di bucket tidak ikut dihapus.`,
      confirmLabel: "Hapus berita",
      icon: "trash",
      onConfirm: () => void deleteNewsItem(item),
    });
  };

  const currentMediaUnavailable =
    form.konten && !media.some((item) => item.path === form.konten);

  return (
    <section className={styles.manager} aria-labelledby="news-manager-title">
      <div className={styles.header}>
        <div>
          <span className={styles.eyebrow}>KONTEN WEBSITE</span>
          <h2 id="news-manager-title">Kelola Berita</h2>
          <p>
            Semua berita tampil di halaman Semua Berita; pilih apakah berita
            tertentu juga ditampilkan di beranda.
          </p>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={async () => {
              const result = await loadData();
              if (result.ok) {
                showPopup({
                  kind: "success",
                  title: "Data diperbarui",
                  message: "Daftar berita dan media sudah dimuat ulang.",
                });
              }
            }}
            disabled={isLoading}
          >
            Muat ulang
          </button>
          <button
            type="button"
            className={styles.primaryButton}
            onClick={openCreate}
          >
            + Tambah Berita
          </button>
        </div>
      </div>

      {loadError && (
        <div className={styles.loadError} role="alert">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={async () => {
              const result = await loadData();
              if (result.ok) {
                showPopup({
                  kind: "success",
                  title: "Data diperbarui",
                  message: "Daftar berita dan media sudah dimuat ulang.",
                });
              }
            }}
          >
            Coba lagi
          </button>
        </div>
      )}

      {isLoading ? (
        <div className={styles.emptyState}>Memuat data berita...</div>
      ) : sortedNews.length === 0 ? (
        <div className={styles.emptyState}>
          <strong>Belum ada berita di tabel Supabase.</strong>
          <span>
            Berita baru tampil di Semua Berita; pilih opsi beranda jika ingin
            menampilkannya juga di beranda.
          </span>
        </div>
      ) : (
        <div className={styles.grid}>
          {sortedNews.map((item) => (
            <article className={styles.card} key={item.id}>
              <div className={styles.preview}>
                {item.mediaUrl ? (
                  isVideo(item) ? (
                    <video src={item.mediaUrl} muted preload="metadata" />
                  ) : (
                    <img src={item.mediaUrl} alt="" />
                  )
                ) : (
                  <span>Tanpa media</span>
                )}
                <span
                  className={
                    item.show ? styles.publishedBadge : styles.draftBadge
                  }
                >
                  {item.show ? "Beranda + semua berita" : "Semua berita saja"}
                </span>
              </div>
              <div className={styles.cardBody}>
                <div className={styles.metadata}>
                  <span>{item.kategori}</span>
                  <time dateTime={item.tanggal_berita}>
                    {formatDate(item.tanggal_berita)}
                  </time>
                </div>
                {item.badge && <span className={styles.labelBadge}>{item.badge}</span>}
                <h3>{item.judul}</h3>
                <p>{item.isi}</p>
                <div className={styles.cardActions}>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={() => openEdit(item)}
                  >
                    Ubah
                  </button>
                  <button
                    type="button"
                    className={styles.deleteButton}
                    onClick={() => confirmDelete(item)}
                    disabled={deletingId === item.id}
                  >
                    {deletingId === item.id ? "Menghapus..." : "Hapus"}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {editor && (
        <div
          className={styles.modalBackdrop}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeEditor();
          }}
        >
          <section
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="news-editor-title"
          >
            <div className={styles.modalHeader}>
              <div>
                <span className={styles.eyebrow}>KONTEN WEBSITE</span>
                <h3 id="news-editor-title">
                  {editor.mode === "edit" ? "Ubah Berita" : "Tambah Berita"}
                </h3>
              </div>
              <button
                type="button"
                className={styles.closeButton}
                aria-label="Tutup form"
                onClick={closeEditor}
              >
                ×
              </button>
            </div>

            <form className={styles.form} onSubmit={saveNews}>
              <label htmlFor="news-title">Judul</label>
              <input
                id="news-title"
                value={form.judul}
                maxLength={200}
                onChange={(event) =>
                  setForm((current) => ({ ...current, judul: event.target.value }))
                }
                required
              />

              <div className={styles.formRow}>
                <div>
                  <label htmlFor="news-date">Tanggal berita</label>
                  <input
                    id="news-date"
                    type="date"
                    value={form.tanggal_berita}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        tanggal_berita: event.target.value,
                      }))
                    }
                    required
                  />
                </div>
                <div>
                  <label htmlFor="news-category">Kategori</label>
                  <input
                    id="news-category"
                    value={form.kategori}
                    maxLength={80}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        kategori: event.target.value,
                      }))
                    }
                    placeholder="Contoh: Kegiatan"
                    required
                  />
                </div>
              </div>

              <label htmlFor="news-badge">Badge (opsional)</label>
              <input
                id="news-badge"
                value={form.badge || ""}
                maxLength={80}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    badge: event.target.value || null,
                  }))
                }
                placeholder="Contoh: Terbaru"
              />

              <label htmlFor="news-content">Media dari bucket</label>
              <select
                id="news-content"
                value={form.konten || ""}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    konten: event.target.value || null,
                  }))
                }
              >
                <option value="">Tanpa media</option>
                {currentMediaUnavailable && (
                  <option value={form.konten || ""}>
                    Media saat ini: {form.konten}
                  </option>
                )}
                {media.map((item) => (
                  <option value={item.path} key={item.path}>
                    {item.path}
                  </option>
                ))}
              </select>
              <span className={styles.hint}>
                Pilih file yang sudah ada atau unggah PNG, JPEG, atau MP4 (maksimal
                30 MB).
              </span>
              <input
                className={styles.fileInput}
                type="file"
                accept="image/png,image/jpeg,video/mp4"
                onChange={(event) =>
                  setSelectedFile(event.target.files?.[0] || null)
                }
              />
              {selectedFile && (
                <div className={styles.selectedFile}>
                  <span>{selectedFile.name}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedFile(null)}
                    aria-label="Batalkan file terpilih"
                  >
                    ×
                  </button>
                </div>
              )}

              <label htmlFor="news-body">Isi berita</label>
              <textarea
                id="news-body"
                value={form.isi}
                maxLength={50000}
                rows={6}
                onChange={(event) =>
                  setForm((current) => ({ ...current, isi: event.target.value }))
                }
                required
              />

              <label className={styles.publishToggle}>
                <input
                  type="checkbox"
                  checked={form.show}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      show: event.target.checked,
                    }))
                  }
                />
                Tampilkan berita ini juga di beranda
              </label>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={closeEditor}
                  disabled={isSaving}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className={styles.primaryButton}
                  disabled={isSaving}
                >
                  {isSaving
                    ? "Menyimpan..."
                    : editor.mode === "edit"
                      ? "Simpan Perubahan"
                      : "Tambah Berita"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
