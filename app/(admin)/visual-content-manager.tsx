"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import type { NewsMedia } from "@/lib/news-types";
import { getMediaFileName, MAX_MEDIA_ASSETS } from "@/lib/media-assets";
import type {
  VisualCollection,
  VisualContentRecord,
} from "@/lib/visual-content";
import { MAX_HOMEPAGE_GALLERY_ITEMS } from "@/lib/content-limits";
import type { ActionPopupNotice } from "./action-popup";
import styles from "./visual-content-manager.module.css";
import RemoteImage, { RemoteVideo } from "../remote-image";
import { useSiteReady } from "../use-site-ready";

type EditorState = "create" | { mode: "edit"; item: VisualContentRecord };

const COLLECTION_LABELS: Record<
  VisualCollection,
  {
    title: string;
    description: string;
    itemLabel: string;
    acceptedTypes: string;
    mediaHint: string;
  }
> = {
  galeri: {
    title: "Galeri Kegiatan",
    description: "Kelola foto yang tampil di bagian galeri dan halaman semua galeri.",
    itemLabel: "Galeri",
    acceptedTypes: "image/png,image/jpeg,image/webp,video/mp4",
    mediaHint:
      "Gambar dan MP4 bisa dicampur; setiap file maksimal 30 MB.",
  },
  hero: {
    title: "Banner Hero",
    description: "Kelola gambar PNG atau JPEG pada slider utama halaman beranda.",
    itemLabel: "Banner",
    acceptedTypes: "image/png,image/jpeg",
    mediaHint: "Hero hanya menerima gambar PNG atau JPEG (maksimal 30 MB).",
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
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [assetPaths, setAssetPaths] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [showOnHome, setShowOnHome] = useState(true);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [updatingVisibilityId, setUpdatingVisibilityId] = useState<number | null>(
    null
  );
  const mediaSources = useMemo(
    () => items.map((item) => item.mediaUrl),
    [items]
  );
  const markMediaReady = useSiteReady(isLoading, mediaSources);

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

  const refreshData = async () => {
    setIsRefreshing(true);
    try {
      if (await loadData()) {
        showPopup({
          kind: "success",
          title: "Data diperbarui",
          message: `Daftar ${config.title.toLowerCase()} sudah dimuat ulang.`,
        });
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  const openCreate = () => {
    setEditor("create");
    setAssetPaths([]);
    setName("");
    setShowOnHome(false);
    setSelectedFiles([]);
  };

  const openEdit = (item: VisualContentRecord) => {
    setEditor({ mode: "edit", item });
    setAssetPaths(
      collection === "hero"
        ? item.assetPaths.filter((path) => /\.(png|jpe?g)$/i.test(path))
        : item.assetPaths
    );
    setName(item.name || "");
    setShowOnHome(item.show);
    setSelectedFiles([]);
  };

  const closeEditor = () => {
    if (isSaving) return;
    setEditor(null);
    setSelectedFiles([]);
  };

  const saveItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editor) return;

    if (collection === "galeri" && !name.trim()) {
      showPopup({
        kind: "error",
        title: "Nama galeri diperlukan",
        message: "Masukkan nama yang akan ditampilkan di halaman semua-galeri.",
      });
      return;
    }

    setIsSaving(true);
    try {
      if (assetPaths.length + selectedFiles.length > MAX_MEDIA_ASSETS) {
        throw new Error(`Pilih maksimal ${MAX_MEDIA_ASSETS} file media.`);
      }
      const uploadedPaths: string[] = [];
      for (const file of selectedFiles) {
        const upload = new FormData();
        upload.set("file", file);
        const uploadResponse = await fetch(mediaEndpoint, {
          method: "POST",
          body: upload,
        });
        if (uploadResponse.status === 401) {
          onSessionEnded();
          throw new Error("Sesi Anda telah berakhir. Silakan login kembali.");
        }
        const uploadResult = await readJson<{
          path?: string;
          url?: string | null;
          contentType?: string;
          error?: string;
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
        uploadedPaths.push(uploadResult.path);
      }
      const nextAssetPaths = [...new Set([...assetPaths, ...uploadedPaths])];
      if (nextAssetPaths.length === 0) {
        throw new Error("Pilih media dari bucket atau unggah file terlebih dahulu.");
      }
      if (nextAssetPaths.length > MAX_MEDIA_ASSETS) {
        throw new Error(`Pilih maksimal ${MAX_MEDIA_ASSETS} file media.`);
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
          body: JSON.stringify({ assetPaths: nextAssetPaths, ...metadata }),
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
      setSelectedFiles([]);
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

  const toggleGalleryVisibility = async (item: VisualContentRecord) => {
    if (collection !== "galeri") return;
    const show = !item.show;
    if (
      show &&
      items.filter((entry) => entry.show).length >=
        MAX_HOMEPAGE_GALLERY_ITEMS
    ) {
      showPopup({
        kind: "error",
        title: "Batas galeri beranda tercapai",
        message: `Maksimal ${MAX_HOMEPAGE_GALLERY_ITEMS} galeri dapat ditampilkan di beranda. Nonaktifkan galeri lain terlebih dahulu.`,
      });
      return;
    }

    setUpdatingVisibilityId(item.id);
    try {
      const response = await fetch(`${endpoint}/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetPaths: item.assetPaths,
          name: item.name || "",
          show,
        }),
      });
      if (response.status === 401) {
        onSessionEnded();
        return;
      }

      const result = await readJson<{
        item?: VisualContentRecord;
        error?: string;
      }>(response);
      if (!response.ok || !result.item) {
        throw new Error(result.error || "Status galeri belum diperbarui.");
      }

      setItems((current) =>
        current.map((entry) =>
          entry.id === result.item!.id ? result.item! : entry
        )
      );
      showPopup({
        kind: "success",
        title: show ? "Galeri ditampilkan di beranda" : "Galeri dipindahkan",
        message: show
          ? `“${item.name || item.assetPath}” masuk ke bagian Beranda + Semua Galeri.`
          : `“${item.name || item.assetPath}” sekarang hanya tampil di Semua Galeri.`,
      });
    } catch (error) {
      showPopup({
        kind: "error",
        title: "Status foto belum diperbarui",
        message:
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan saat memperbarui status galeri.",
      });
    } finally {
      setUpdatingVisibilityId(null);
    }
  };

  const currentAssetUnavailable =
    assetPaths.some((path) => !media.some((item) => item.path === path));
  const visiblePhotoCount = items.filter((item) => item.show).length;
  const homepageGalleryLimitReached =
    visiblePhotoCount >= MAX_HOMEPAGE_GALLERY_ITEMS;
  const homepageGalleryItems = items.filter((item) => item.show);
  const allGalleryItems = items.filter((item) => !item.show);

  const renderCard = (item: VisualContentRecord, index: number) => (
    <article className={styles.card} key={item.id}>
      <div className={styles.preview}>
        {item.mediaItems[0]?.contentType === "video/mp4" ? (
          <RemoteVideo
            src={item.mediaItems[0].url}
            muted
            preload="metadata"
            frameStyle={{ height: "100%" }}
            onReady={markMediaReady}
          />
        ) : (
          <RemoteImage
            src={item.mediaItems[0]?.url ?? item.mediaUrl}
            alt={`${config.itemLabel} ${index + 1}`}
            loading="eager"
            frameStyle={{ height: "100%" }}
            onReady={markMediaReady}
          />
        )}
      </div>
      <div className={styles.cardBody}>
        <span className={styles.fileName}>
          {collection === "galeri"
            ? item.name || item.assetPath
            : getMediaFileName(item.assetPath)}
        </span>
        {collection === "galeri" && (
          <button
            type="button"
            className={styles.cardVisibilityToggle}
            role="switch"
            aria-checked={item.show}
            aria-label={
              item.show
                ? `Pindahkan ${item.name || item.assetPath} ke Semua Galeri saja`
                : `Tampilkan ${item.name || item.assetPath} di beranda`
            }
            title={
              !item.show && homepageGalleryLimitReached
                ? `Maksimal ${MAX_HOMEPAGE_GALLERY_ITEMS} galeri di beranda`
                : undefined
            }
            disabled={
              updatingVisibilityId === item.id ||
              isRefreshing ||
              (!item.show && homepageGalleryLimitReached)
            }
            onClick={() => void toggleGalleryVisibility(item)}
          >
            <span className={styles.switchTrack} aria-hidden="true">
              <span className={styles.switchThumb} />
            </span>
            <span>
              {updatingVisibilityId === item.id
                ? "Menyimpan..."
                : item.show
                  ? "Beranda + Semua Galeri"
                  : "Semua Galeri Saja"}
            </span>
          </button>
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
  );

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
            disabled={isLoading || isRefreshing}
            onClick={() => void refreshData()}
          >
            {isRefreshing ? "Memuat..." : "Muat ulang"}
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
        <div className={styles.emptyState}>Memuat media...</div>
      ) : items.length === 0 ? (
        <div className={styles.emptyState}>
          <strong>Belum ada media.</strong>
          <span>Tambahkan gambar dari bucket atau unggah file baru.</span>
        </div>
      ) : collection === "galeri" ? (
        <div className={styles.gallerySections}>
          <section className={styles.gallerySection}>
            <header className={styles.sectionHeader}>
              <div>
                <h3>Beranda + Semua Galeri</h3>
                <p>Ditampilkan di beranda dan halaman Semua Galeri.</p>
              </div>
              <span>
                {homepageGalleryItems.length}/{MAX_HOMEPAGE_GALLERY_ITEMS} galeri di beranda
              </span>
            </header>
            {homepageGalleryItems.length > 0 ? (
              <div className={styles.grid}>
                {homepageGalleryItems.map((item, index) =>
                  renderCard(item, index)
                )}
              </div>
            ) : (
              <p className={styles.sectionEmpty}>
                Belum ada foto yang ditampilkan di beranda.
              </p>
            )}
          </section>

          <section className={styles.gallerySection}>
            <header className={styles.sectionHeader}>
              <div>
                <h3>Semua Galeri Saja</h3>
                <p>Hanya tampil di halaman Semua Galeri.</p>
              </div>
              <span>{allGalleryItems.length} foto</span>
            </header>
            {allGalleryItems.length > 0 ? (
              <div className={styles.grid}>
                {allGalleryItems.map((item, index) =>
                  renderCard(item, homepageGalleryItems.length + index)
                )}
              </div>
            ) : (
              <p className={styles.sectionEmpty}>
                Semua foto saat ini juga tampil di beranda.
              </p>
            )}
          </section>
        </div>
      ) : (
        <div className={styles.grid}>
          {items.map((item, index) => renderCard(item, index))}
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
              <label htmlFor={`${collection}-asset`}>
                Media dari bucket (maksimal {MAX_MEDIA_ASSETS})
              </label>
              <select
                id={`${collection}-asset`}
                multiple
                value={assetPaths}
                onChange={(event) =>
                  setAssetPaths(
                    Array.from(
                      event.currentTarget.selectedOptions,
                      (option) => option.value
                    )
                  )
                }
              >
                {currentAssetUnavailable &&
                  assetPaths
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

              {collection === "galeri" && (
                <>
                  <label htmlFor="galeri-name">Nama galeri</label>
                  <input
                    id="galeri-name"
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Contoh: Kegiatan apel pagi"
                    required
                  />
                </>
              )}

              <span className={styles.hint}>
                Pilih beberapa media bucket dan/atau unggah file baru. {config.mediaHint}
              </span>
              <input
                className={styles.fileInput}
                type="file"
                accept={config.acceptedTypes}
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
