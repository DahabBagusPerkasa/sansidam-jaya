"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { NewsMedia } from "@/lib/news-types";
import type {
  VisualCollection,
  VisualContentRecord,
} from "@/lib/visual-content";
import type { ActionPopupNotice } from "./action-popup";
import styles from "./visual-content-manager.module.css";

type EditorState = "create" | { mode: "edit"; item: VisualContentRecord };

const COLLECTION_LABELS: Record<
  VisualCollection,
  { title: string; description: string; itemLabel: string }
> = {
  galeri: {
    title: "Galeri Kegiatan",
    description: "Kelola foto yang tampil di bagian galeri dan halaman semua galeri.",
    itemLabel: "Foto galeri",
  },
  hero: {
    title: "Banner Hero",
    description: "Kelola gambar banner pada slider utama halaman beranda.",
    itemLabel: "Banner",
  },
};

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

async function readJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

function CollectionManager({
  collection,
  showPopup,
  onSessionEnded,
}: {
  collection: VisualCollection;
  showPopup: (notice: ActionPopupNotice) => void;
  onSessionEnded: () => void;
}) {
  const config = COLLECTION_LABELS[collection];
  const endpoint = `/api/content/${collection}`;
  const mediaEndpoint = `/api/admin/content/${collection}/media`;
  const [items, setItems] = useState<VisualContentRecord[]>([]);
  const [media, setMedia] = useState<NewsMedia[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [assetPath, setAssetPath] = useState("");
  const [name, setName] = useState("");
  const [showOnHome, setShowOnHome] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoadError("");
    try {
      const [itemsResponse, mediaResponse] = await Promise.all([
        fetch(endpoint, { cache: "no-store" }),
        fetch(mediaEndpoint, { cache: "no-store" }),
      ]);
      if (itemsResponse.status === 401 || mediaResponse.status === 401) {
        onSessionEnded();
        return false;
      }

      const [itemsResult, mediaResult] = await Promise.all([
        readJson<{ items?: VisualContentRecord[]; error?: string }>(
          itemsResponse
        ),
        readJson<{ media?: NewsMedia[]; error?: string }>(mediaResponse),
      ]);
      if (!itemsResponse.ok || !Array.isArray(itemsResult.items)) {
        throw new Error(itemsResult.error || `Gagal memuat ${config.title}.`);
      }
      if (!mediaResponse.ok || !Array.isArray(mediaResult.media)) {
        throw new Error(mediaResult.error || "Gagal memuat media bucket.");
      }

      setItems(itemsResult.items);
      setMedia(mediaResult.media);
      return true;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : `Gagal memuat ${config.title}.`;
      setLoadError(message);
      showPopup({
        kind: "error",
        title: `${config.title} belum dimuat`,
        message,
      });
      return false;
    } finally {
      setIsLoading(false);
    }
  }, [config.title, endpoint, mediaEndpoint, onSessionEnded, showPopup]);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  const openCreate = () => {
    setEditor("create");
    setAssetPath("");
    setName("");
    setShowOnHome(true);
    setSelectedFile(null);
  };

  const openEdit = (item: VisualContentRecord) => {
    setEditor({ mode: "edit", item });
    setAssetPath(item.assetPath);
    setName(item.name || "");
    setShowOnHome(item.show);
    setSelectedFile(null);
  };

  const closeEditor = () => {
    if (isSaving) return;
    setEditor(null);
    setSelectedFile(null);
  };

  const saveItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editor) return;

    if (collection === "galeri" && !name.trim()) {
      showPopup({
        kind: "error",
        title: "Nama foto diperlukan",
        message: "Masukkan nama yang akan ditampilkan di halaman semua-galeri.",
      });
      return;
    }

    setIsSaving(true);
    try {
      let nextAssetPath = assetPath;
      if (selectedFile) {
        const upload = new FormData();
        upload.set("file", selectedFile);
        const uploadResponse = await fetch(mediaEndpoint, {
          method: "POST",
          body: upload,
        });
        if (uploadResponse.status === 401) {
          onSessionEnded();
          return;
        }

        const uploadResult = await readJson<{
          path?: string;
          url?: string | null;
          contentType?: string;
          error?: string;
        }>(uploadResponse);
        if (!uploadResponse.ok || !uploadResult.path) {
          throw new Error(
            uploadResult.error || "Media belum dapat diunggah."
          );
        }
        const uploadedPath = uploadResult.path;
        const uploadedUrl = uploadResult.url;
        const uploadedContentType = uploadResult.contentType;
        nextAssetPath = uploadedPath;
        if (uploadedUrl && uploadedContentType) {
          setMedia((current) => [
            {
              path: uploadedPath,
              url: uploadedUrl,
              contentType: uploadedContentType,
              size: selectedFile.size,
            },
            ...current.filter((item) => item.path !== uploadedPath),
          ]);
        }
      }

      if (!nextAssetPath) {
        throw new Error("Pilih gambar dari bucket atau unggah file terlebih dahulu.");
      }

      const isEdit = editor !== "create";
      const metadata =
        collection === "galeri"
          ? { name: name.trim(), show: showOnHome }
          : {};
      const response = await fetch(
        isEdit ? `${endpoint}/${editor.item.id}` : endpoint,
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ assetPath: nextAssetPath, ...metadata }),
        }
      );
      if (response.status === 401) {
        onSessionEnded();
        return;
      }

      const result = await readJson<{
        item?: VisualContentRecord;
        error?: string;
      }>(response);
      const savedItem = result.item;
      if (!response.ok || !savedItem) {
        throw new Error(result.error || `${config.title} belum dapat disimpan.`);
      }

      setItems((current) =>
        isEdit
          ? current.map((item) =>
              item.id === savedItem.id ? savedItem : item
            )
          : [savedItem, ...current]
      );
      setEditor(null);
      setSelectedFile(null);
      showPopup({
        kind: "success",
        title: isEdit ? "Media diperbarui" : "Media ditambahkan",
        message: `${config.itemLabel} berhasil disimpan.`,
      });
    } catch (error) {
      showPopup({
        kind: "error",
        title: "Media belum tersimpan",
        message:
          error instanceof Error
            ? error.message
            : `Terjadi kesalahan saat menyimpan ${config.title}.`,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const deleteItem = async (item: VisualContentRecord) => {
    setDeletingId(item.id);
    try {
      const response = await fetch(`${endpoint}/${item.id}`, {
        method: "DELETE",
      });
      if (response.status === 401) {
        onSessionEnded();
        return;
      }
      const result = await readJson<{ error?: string }>(response);
      if (!response.ok) {
        throw new Error(result.error || `${config.itemLabel} belum dapat dihapus.`);
      }

      setItems((current) => current.filter((entry) => entry.id !== item.id));
      showPopup({
        kind: "success",
        title: "Media dihapus",
        message: `${config.itemLabel} berhasil dihapus. File tetap tersimpan di bucket.`,
      });
    } catch (error) {
      showPopup({
        kind: "error",
        title: "Media belum dihapus",
        message:
          error instanceof Error
            ? error.message
            : `Terjadi kesalahan saat menghapus ${config.itemLabel}.`,
      });
    } finally {
      setDeletingId(null);
    }
  };

  const confirmDelete = (item: VisualContentRecord) => {
    showPopup({
      kind: "confirm",
      title: `Hapus ${config.itemLabel.toLowerCase()} ini?`,
      message: `Data akan dihapus dari tabel. File media di bucket tidak ikut dihapus.`,
      confirmLabel: "Hapus media",
      icon: "trash",
      onConfirm: () => void deleteItem(item),
    });
  };

  const currentAssetUnavailable =
    assetPath && !media.some((item) => item.path === assetPath);

  return (
    <section className={styles.collection} aria-labelledby={`${collection}-title`}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>MEDIA WEBSITE</span>
          <h2 id={`${collection}-title`}>{config.title}</h2>
          <p>{config.description}</p>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={isLoading}
            onClick={async () => {
              if (await loadData()) {
                showPopup({
                  kind: "success",
                  title: "Data diperbarui",
                  message: `Daftar ${config.title.toLowerCase()} sudah dimuat ulang.`,
                });
              }
            }}
          >
            Muat ulang
          </button>
          <button
            type="button"
            className={styles.primaryButton}
            onClick={openCreate}
          >
            + Tambah
          </button>
        </div>
      </header>

      {loadError && (
        <div className={styles.loadError} role="alert">
          <span>{loadError}</span>
          <button type="button" onClick={() => void loadData()}>
            Coba lagi
          </button>
        </div>
      )}

      {isLoading ? (
        <div className={styles.emptyState}>Memuat media...</div>
      ) : items.length === 0 ? (
        <div className={styles.emptyState}>
          <strong>Belum ada media.</strong>
          <span>Tambahkan gambar dari bucket atau unggah file baru.</span>
        </div>
      ) : (
        <div className={styles.grid}>
          {items.map((item, index) => (
            <article className={styles.card} key={item.id}>
              <div className={styles.preview}>
                <img
                  src={item.mediaUrl}
                  alt={`${config.itemLabel} ${index + 1}`}
                />
              </div>
              <div className={styles.cardBody}>
                <span className={styles.fileName}>
                  {collection === "galeri"
                    ? item.name || item.assetPath
                    : item.assetPath}
                </span>
                {collection === "galeri" && (
                  <span className={styles.visibilityStatus}>
                    {item.show ? "Tampil di beranda" : "Semua galeri saja"}
                  </span>
                )}
                <time dateTime={item.created_at}>
                  Ditambahkan {formatDate(item.created_at)}
                </time>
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
                    disabled={deletingId === item.id}
                    onClick={() => confirmDelete(item)}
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
            aria-labelledby={`${collection}-editor-title`}
          >
            <header className={styles.modalHeader}>
              <div>
                <span className={styles.eyebrow}>MEDIA WEBSITE</span>
                <h3 id={`${collection}-editor-title`}>
                  {editor === "create" ? "Tambah" : "Ubah"} {config.itemLabel}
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
            </header>

            <form className={styles.form} onSubmit={saveItem}>
              <label htmlFor={`${collection}-asset`}>Gambar dari bucket</label>
              <select
                id={`${collection}-asset`}
                value={assetPath}
                onChange={(event) => setAssetPath(event.target.value)}
              >
                <option value="">Pilih gambar...</option>
                {currentAssetUnavailable && (
                  <option value={assetPath}>Media saat ini: {assetPath}</option>
                )}
                {media.map((item) => (
                  <option value={item.path} key={item.path}>
                    {item.path}
                  </option>
                ))}
              </select>

              {collection === "galeri" && (
                <>
                  <label htmlFor="galeri-name">Nama foto</label>
                  <input
                    id="galeri-name"
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Contoh: Kegiatan apel pagi"
                    required
                  />
                  <label className={styles.checkboxRow}>
                    <input
                      type="checkbox"
                      checked={showOnHome}
                      onChange={(event) => setShowOnHome(event.target.checked)}
                    />
                    <span>Tampilkan juga di beranda</span>
                  </label>
                </>
              )}

              <span className={styles.hint}>
                Pilih file yang sudah ada atau unggah PNG, JPEG, maupun WebP
                (maksimal 30 MB).
              </span>
              <input
                className={styles.fileInput}
                type="file"
                accept="image/png,image/jpeg,image/webp"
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
                    : editor === "create"
                      ? "Tambah"
                      : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}

export default function VisualContentManager({
  collection,
  showPopup,
  onSessionEnded,
}: {
  collection: VisualCollection;
  showPopup: (notice: ActionPopupNotice) => void;
  onSessionEnded: () => void;
}) {
  return (
    <div className={styles.manager}>
      <CollectionManager
        collection={collection}
        showPopup={showPopup}
        onSessionEnded={onSessionEnded}
      />
    </div>
  );
}
