"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import type { NewsMedia } from "@/lib/news-types";
import type { SocialMediaRecord } from "@/lib/social-media";
import { getMediaFileName } from "@/lib/media-assets";
import RemoteImage from "../remote-image";
import type { ActionPopupNotice } from "./action-popup";
import styles from "./social-media-manager.module.css";
import { useSiteReady } from "../use-site-ready";

type EditorState = "create" | { mode: "edit"; item: SocialMediaRecord };

async function readJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

export default function SocialMediaManager({
  showPopup,
  onSessionEnded,
}: {
  showPopup: (notice: ActionPopupNotice) => void;
  onSessionEnded: () => void;
}) {
  const [items, setItems] = useState<SocialMediaRecord[]>([]);
  const [media, setMedia] = useState<NewsMedia[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [link, setLink] = useState("");
  const [iconPath, setIconPath] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const iconSources = useMemo(
    () => items.map((item) => item.iconUrl),
    [items]
  );
  const markIconReady = useSiteReady(isLoading, iconSources);

  const loadData = useCallback(async () => {
    setLoadError("");
    try {
      const [itemsResponse, mediaResponse] = await Promise.all([
        fetch("/api/admin/social-media", { cache: "no-store" }),
        fetch("/api/admin/social-media/media", { cache: "no-store" }),
      ]);
      if (itemsResponse.status === 401 || mediaResponse.status === 401) {
        onSessionEnded();
        return false;
      }
      const [itemsResult, mediaResult] = await Promise.all([
        readJson<{ items?: SocialMediaRecord[]; error?: string }>(itemsResponse),
        readJson<{ media?: NewsMedia[]; error?: string }>(mediaResponse),
      ]);
      if (!itemsResponse.ok || !Array.isArray(itemsResult.items)) {
        throw new Error(itemsResult.error || "Gagal memuat daftar media sosial.");
      }
      if (!mediaResponse.ok || !Array.isArray(mediaResult.media)) {
        throw new Error(mediaResult.error || "Gagal memuat bucket media-sosial.");
      }
      setItems(itemsResult.items);
      setMedia(mediaResult.media);
      return true;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Gagal memuat media sosial.";
      setLoadError(message);
      showPopup({
        kind: "error",
        title: "Media sosial belum dimuat",
        message,
      });
      return false;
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
      if (await loadData()) {
        showPopup({
          kind: "success",
          title: "Data diperbarui",
          message: "Daftar media sosial dan ikon sudah dimuat ulang.",
        });
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  const openCreate = () => {
    setEditor("create");
    setLink("");
    setIconPath("");
    setSelectedFile(null);
  };

  const openEdit = (item: SocialMediaRecord) => {
    setEditor({ mode: "edit", item });
    setLink(item.link);
    setIconPath(item.iconPath);
    setSelectedFile(null);
  };

  const saveItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editor) return;
    setIsSaving(true);
    try {
      let nextIconPath = iconPath;
      if (selectedFile) {
        const data = new FormData();
        data.set("file", selectedFile);
        const uploadResponse = await fetch("/api/admin/social-media/media", {
          method: "POST",
          body: data,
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
          throw new Error(uploadResult.error || "Ikon belum dapat diunggah.");
        }
        nextIconPath = uploadResult.path;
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
      const isEdit = editor !== "create";
      const response = await fetch(
        isEdit ? `/api/admin/social-media/${editor.item.id}` : "/api/admin/social-media",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ link, icon: nextIconPath }),
        }
      );
      if (response.status === 401) {
        onSessionEnded();
        return;
      }
      const result = await readJson<{
        item?: SocialMediaRecord;
        error?: string;
      }>(response);
      if (!response.ok || !result.item) {
        throw new Error(result.error || "Media sosial belum dapat disimpan.");
      }
      setItems((current) =>
        isEdit
          ? current.map((item) => (item.id === result.item!.id ? result.item! : item))
          : [...current, result.item!]
      );
      setEditor(null);
      setSelectedFile(null);
      showPopup({
        kind: "success",
        title: isEdit ? "Media sosial diperbarui" : "Media sosial ditambahkan",
        message: "Tautan dan ikon berhasil disimpan.",
      });
    } catch (error) {
      showPopup({
        kind: "error",
        title: "Media sosial belum tersimpan",
        message:
          error instanceof Error ? error.message : "Terjadi kesalahan saat menyimpan.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const deleteItem = async (item: SocialMediaRecord) => {
    setDeletingId(item.id);
    try {
      const response = await fetch(`/api/admin/social-media/${item.id}`, {
        method: "DELETE",
      });
      if (response.status === 401) {
        onSessionEnded();
        return;
      }
      const result = await readJson<{ error?: string }>(response);
      if (!response.ok) {
        throw new Error(result.error || "Media sosial belum dapat dihapus.");
      }
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      showPopup({
        kind: "success",
        title: "Media sosial dihapus",
        message: "Tautan sudah dihapus. File ikon tetap tersimpan di bucket.",
      });
    } catch (error) {
      showPopup({
        kind: "error",
        title: "Media sosial belum dihapus",
        message:
          error instanceof Error ? error.message : "Terjadi kesalahan saat menghapus.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const confirmDelete = (item: SocialMediaRecord) => {
    showPopup({
      kind: "confirm",
      title: "Hapus media sosial ini?",
      message: "Tautan dihapus dari website. File ikon tetap ada di bucket.",
      confirmLabel: "Hapus",
      icon: "trash",
      onConfirm: () => void deleteItem(item),
    });
  };

  const iconUnavailable = iconPath && !media.some((item) => item.path === iconPath);

  return (
    <section className={styles.manager} aria-labelledby="social-media-title">
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>KONTAK WEBSITE</span>
          <h2 id="social-media-title">Kelola Media Sosial</h2>
          <p>Atur tautan dan ikon media sosial yang tampil di bagian kontak website.</p>
        </div>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => void refreshData()}
            disabled={isLoading || isRefreshing}
          >
            {isRefreshing ? "Memuat..." : "Muat ulang"}
          </button>
          <button type="button" className={styles.primaryButton} onClick={openCreate}>
            + Tambah Media Sosial
          </button>
        </div>
      </header>

      {loadError && (
        <div className={styles.error} role="alert">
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
        <p className={styles.empty} role="status">Memuat tautan dan ikon...</p>
      ) : items.length === 0 ? (
        <p className={styles.empty}>Belum ada tautan media sosial.</p>
      ) : (
        <div className={styles.grid}>
          {items.map((item) => (
            <article className={styles.card} key={item.id}>
              <RemoteImage
                src={item.iconUrl}
                alt=""
                frameClassName={styles.icon}
                className={styles.iconImage}
                frameStyle={{ width: 48, height: 48, flex: "0 0 auto" }}
                loading="eager"
                onReady={markIconReady}
              />
              <a href={item.link} target="_blank" rel="noopener noreferrer">
                {item.link}
              </a>
              <div className={styles.cardActions}>
                <button type="button" className={styles.secondaryButton} onClick={() => openEdit(item)}>Ubah</button>
                <button
                  type="button"
                  className={styles.deleteButton}
                  disabled={deletingId === item.id}
                  onClick={() => confirmDelete(item)}
                >
                  {deletingId === item.id ? "Menghapus..." : "Hapus"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {editor && (
        <div className={styles.backdrop} role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !isSaving) setEditor(null);
        }}>
          <section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="social-editor-title">
            <header className={styles.dialogHeader}>
              <h3 id="social-editor-title">{editor === "create" ? "Tambah" : "Ubah"} Media Sosial</h3>
              <button type="button" aria-label="Tutup form" onClick={() => !isSaving && setEditor(null)}>×</button>
            </header>
            <form className={styles.form} onSubmit={saveItem}>
              <label htmlFor="social-link">Tautan</label>
              <input
                id="social-link"
                type="url"
                value={link}
                onChange={(event) => setLink(event.target.value)}
                placeholder="https://..."
                required
              />
              <label htmlFor="social-icon">Ikon dari bucket media-sosial</label>
              <select id="social-icon" value={iconPath} onChange={(event) => setIconPath(event.target.value)}>
                <option value="">Pilih ikon...</option>
                {iconUnavailable && <option value={iconPath}>Ikon saat ini: {iconPath}</option>}
                {media.map((item) => <option key={item.path} value={item.path}>{getMediaFileName(item.path)}</option>)}
              </select>
              <span className={styles.hint}>Pilih ikon yang sudah ada atau unggah image/jpeg, image/png, atau image/webp (maksimal 30 MB).</span>
              <input
                className={styles.fileInput}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => setSelectedFile(event.target.files?.[0] || null)}
              />
              {selectedFile && <span className={styles.hint}>Ikon baru: {selectedFile.name}</span>}
              <div className={styles.dialogActions}>
                <button type="button" className={styles.secondaryButton} onClick={() => setEditor(null)} disabled={isSaving}>Batal</button>
                <button type="submit" className={styles.primaryButton} disabled={isSaving}>
                  {isSaving ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
