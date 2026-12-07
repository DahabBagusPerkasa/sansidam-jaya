"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { NewsInput, NewsMedia, NewsRecord } from "@/lib/news-types";
import { MAX_HOMEPAGE_NEWS } from "@/lib/content-limits";
import { getMediaFileName, MAX_MEDIA_ASSETS } from "@/lib/media-assets";
import RemoteImage, { RemoteVideo } from "../remote-image";
import { useSiteReady } from "../use-site-ready";
import type { ActionPopupNotice } from "./action-popup";
import styles from "./news-manager.module.css";

type NewsForm = NewsInput;
type EditorState = { mode: "create" } | { mode: "edit"; item: NewsRecord };

const EMPTY_FORM: NewsForm = {
  konten: null,
  mediaPaths: [],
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

function isVideo(media: {
  contentType?: string;
  mediaUrl?: string | null;
  url?: string;
}): boolean {
  const type = media.contentType;
  const mediaUrl = media.mediaUrl ?? media.url;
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
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [form, setForm] = useState<NewsForm>(EMPTY_FORM);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [updatingVisibilityId, setUpdatingVisibilityId] = useState<number | null>(
    null
  );

  const sortedNews = useMemo(
    () =>
      [...news].sort(
        (a, b) =>
          b.tanggal_berita.localeCompare(a.tanggal_berita) ||
          b.created_at.localeCompare(a.created_at)
      ),
    [news]
  );
  const mediaSources = useMemo(
    () =>
      news
        .map((item) => item.mediaUrl)
        .filter((source): source is string => Boolean(source)),
    [news]
  );
  const markMediaReady = useSiteReady(isLoading, mediaSources);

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

  const refreshData = async () => {
    setIsRefreshing(true);
    try {
      const result = await loadData();
      if (result.ok) {
        showPopup({
          kind: "success",
          title: "Data diperbarui",
          message: "Daftar berita dan media sudah dimuat ulang.",
        });
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  const openCreate = () => {
    setEditor({ mode: "create" });
    setForm({ ...EMPTY_FORM, tanggal_berita: new Date().toISOString().slice(0, 10) });
    setSelectedFiles([]);
  };

  const openEdit = (item: NewsRecord) => {
    setEditor({ mode: "edit", item });
    setForm({
      konten: item.konten,
      mediaPaths: item.mediaPaths,
      judul: item.judul,
      tanggal_berita: item.tanggal_berita,
      isi: item.isi,
      kategori: item.kategori,
      badge: item.badge,
      show: item.show,
    });
    setSelectedFiles([]);
  };

  const closeEditor = () => {
    if (isSaving) return;
    setEditor(null);
    setSelectedFiles([]);
  };

  const saveNews = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editor) return;

    setIsSaving(true);
    try {
      if (form.mediaPaths.length + selectedFiles.length > MAX_MEDIA_ASSETS) {
        throw new Error(`Pilih maksimal ${MAX_MEDIA_ASSETS} file media.`);
      }
      const uploadedMedia: string[] = [];
      for (const file of selectedFiles) {
        const upload = new FormData();
        upload.set("file", file);
        const uploadResponse = await fetch("/api/admin/news/media", {
          method: "POST",
          body: upload,
        });
        if (uploadResponse.status === 401) {
          onSessionEnded();
          throw new Error("Sesi Anda telah berakhir. Silakan login kembali.");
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
        if (uploadResult.url && uploadResult.contentType) {
          setMedia((current) => [
            {
              path: uploadResult.path!,
              url: uploadResult.url!,
              contentType: uploadResult.contentType!,
              size: file.size,
            },
            ...current.filter((item) => item.path !== uploadResult.path),
          ]);
        }
        uploadedMedia.push(uploadResult.path);
      }
      const mediaPaths = [...new Set([...form.mediaPaths, ...uploadedMedia])];

      const payload: NewsInput = {
        ...form,
        konten: mediaPaths[0] || null,
        mediaPaths,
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
      setSelectedFiles([]);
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

  const toggleNewsVisibility = async (item: NewsRecord) => {
    const show = !item.show;
    if (show && news.filter((entry) => entry.show).length >= MAX_HOMEPAGE_NEWS) {
      showPopup({
        kind: "error",
        title: "Batas berita beranda tercapai",
        message: `Maksimal ${MAX_HOMEPAGE_NEWS} berita dapat ditampilkan di beranda. Nonaktifkan berita lain terlebih dahulu.`,
      });
      return;
    }

    setUpdatingVisibilityId(item.id);
    try {
      const response = await fetch(`/api/admin/news/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          konten: item.konten,
          mediaPaths: item.mediaPaths,
          judul: item.judul,
          tanggal_berita: item.tanggal_berita,
          isi: item.isi,
          kategori: item.kategori,
          badge: item.badge,
          show,
        } satisfies NewsInput),
      });
      if (response.status === 401) {
        onSessionEnded();
        return;
      }

      const result = await readJson<{ news?: NewsRecord; error?: string }>(
        response
      );
      if (!response.ok || !result.news) {
        throw new Error(result.error || "Status berita belum dapat diperbarui.");
      }

      setNews((current) =>
        current.map((entry) =>
          entry.id === result.news!.id ? result.news! : entry
        )
      );
      showPopup({
        kind: "success",
        title: show ? "Berita ditampilkan di beranda" : "Berita dipindahkan",
        message: show
          ? `“${item.judul}” masuk ke bagian Beranda + Semua Berita.`
          : `“${item.judul}” sekarang hanya tampil di Semua Berita.`,
      });
    } catch (error) {
      showPopup({
        kind: "error",
        title: "Status berita belum diperbarui",
        message:
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan saat memperbarui status berita.",
      });
    } finally {
      setUpdatingVisibilityId(null);
    }
  };

  const currentMediaUnavailable = form.mediaPaths.some(
    (path) => !media.some((item) => item.path === path)
  );
  const visibleNewsCount = news.filter((item) => item.show).length;
  const homepageNews = sortedNews.filter((item) => item.show);
  const allNewsOnly = sortedNews.filter((item) => !item.show);

  const renderNewsCard = (item: NewsRecord) => (
    <article className={styles.card} key={item.id}>
      <div className={styles.preview}>
        {item.mediaItems[0] ? (
          isVideo(item.mediaItems[0]) ? (
            <RemoteVideo
              src={item.mediaItems[0].url}
              muted
              preload="metadata"
              frameStyle={{ height: "100%" }}
              onReady={markMediaReady}
            />
          ) : (
            <RemoteImage
              src={item.mediaItems[0].url}
              alt=""
              loading="eager"
              frameStyle={{ height: "100%" }}
              onReady={markMediaReady}
            />
          )
        ) : (
          <span>Tanpa media</span>
        )}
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
        <button
          type="button"
          className={styles.cardVisibilityToggle}
          role="switch"
          aria-checked={item.show}
          aria-label={
            item.show
              ? `Pindahkan ${item.judul} ke Semua Berita saja`
              : `Tampilkan ${item.judul} di beranda`
          }
          title={
            !item.show && visibleNewsCount >= MAX_HOMEPAGE_NEWS
              ? `Maksimal ${MAX_HOMEPAGE_NEWS} berita di beranda`
              : undefined
          }
          disabled={
            updatingVisibilityId === item.id ||
            isRefreshing ||
            (!item.show && visibleNewsCount >= MAX_HOMEPAGE_NEWS)
          }
          onClick={() => void toggleNewsVisibility(item)}
        >
          <span className={styles.switchTrack} aria-hidden="true">
            <span className={styles.switchThumb} />
          </span>
          <span>
            {updatingVisibilityId === item.id
              ? "Menyimpan..."
              : item.show
                ? "Beranda + Semua Berita"
                : "Semua Berita Saja"}
          </span>
        </button>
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
  );

  return (
    <section className={styles.manager} aria-labelledby="news-manager-title">
      <div className={styles.header}>
        <div>
          <span className={styles.eyebrow}>KONTEN WEBSITE</span>
          <h2 id="news-manager-title">Kelola Berita</h2>
          <p>
            Geser toggle pada kartu berita untuk memindahkannya antara beranda
            dan halaman Semua Berita.
          </p>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => void refreshData()}
            disabled={isLoading || isRefreshing}
          >
            {isRefreshing ? "Memuat..." : "Muat ulang"}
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
            onClick={() => void refreshData()}
            disabled={isRefreshing}
          >
            {isRefreshing ? "Memuat..." : "Coba lagi"}
          </button>
        </div>
      )}

      {isLoading ? (
        <div className={styles.emptyState}>Memuat data berita...</div>
      ) : sortedNews.length === 0 ? (
        <div className={styles.emptyState}>
          <strong>Belum ada berita di tabel Supabase.</strong>
          <span>
            Tambahkan berita terlebih dahulu, lalu atur tampil di beranda lewat
            toggle pada kartunya.
          </span>
        </div>
      ) : (
        <div className={styles.newsSections}>
          <section className={styles.newsSection}>
            <header className={styles.sectionHeader}>
              <div>
                <h3>Beranda + Semua Berita</h3>
                <p>
                  Ditampilkan di beranda dan halaman Semua Berita.
                </p>
              </div>
              <span>
                {homepageNews.length}/{MAX_HOMEPAGE_NEWS} berita di beranda
              </span>
            </header>
            {homepageNews.length > 0 ? (
              <div className={styles.grid}>{homepageNews.map(renderNewsCard)}</div>
            ) : (
              <p className={styles.sectionEmpty}>
                Belum ada berita yang ditampilkan di beranda.
              </p>
            )}
          </section>

          <section className={styles.newsSection}>
            <header className={styles.sectionHeader}>
              <div>
                <h3>Semua Berita Saja</h3>
                <p>Hanya tampil di halaman Semua Berita.</p>
              </div>
              <span>{allNewsOnly.length} berita</span>
            </header>
            {allNewsOnly.length > 0 ? (
              <div className={styles.grid}>{allNewsOnly.map(renderNewsCard)}</div>
            ) : (
              <p className={styles.sectionEmpty}>
                Semua berita saat ini juga tampil di beranda.
              </p>
            )}
          </section>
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

              <label htmlFor="news-content">
                Media dari bucket (maksimal {MAX_MEDIA_ASSETS})
              </label>
              <select
                id="news-content"
                multiple
                value={form.mediaPaths}
                onChange={(event) => {
                  const mediaPaths = Array.from(
                    event.currentTarget.selectedOptions,
                    (option) => option.value
                  );
                  setForm((current) => ({ ...current, mediaPaths }));
                }}
              >
                {currentMediaUnavailable &&
                  form.mediaPaths
                    .filter((path) => !media.some((item) => item.path === path))
                    .map((path) => (
                      <option value={path} key={path}>
                        Media saat ini: {path}
                      </option>
                    ))}
                {media.map((item) => (
                  <option value={item.path} key={item.path}>
                    {getMediaFileName(item.path)}
                  </option>
                ))}
              </select>
              <span className={styles.hint}>
                Pilih satu atau lebih file bucket, dan/atau unggah file baru. Bisa mencampur gambar dan MP4; setiap file maksimal 30 MB.
              </span>
              <input
                className={styles.fileInput}
                type="file"
                accept="image/png,image/jpeg,video/mp4"
                multiple
                onChange={(event) => {
                  setSelectedFiles(Array.from(event.target.files || []));
                }}
              />
              {selectedFiles.length > 0 && (
                <div className={styles.selectedFile}>
                  <span>{selectedFiles.map((file) => file.name).join(", ")}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedFiles([])}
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
