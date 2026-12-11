"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePublicVisualContent } from "../../use-public-visual-content";
import RemoteImage, { RemoteVideo } from "../../remote-image";
import MediaCarousel from "../../media-carousel";
import { useSiteReady } from "../../use-site-ready";
import { useScrollAnimations } from "../../use-scroll-animations";
import styles from "./semua-galeri.module.css";

function formatCreatedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

function getImageLabel(path: string, label?: string | null): string {
  if (label?.trim()) return label.trim();
  const fileName = path.split("/").pop()?.replace(/\.[^.]+$/, "") ?? "";
  return fileName.replace(/[-_]+/g, " ") || "Dokumentasi kegiatan Sansidam Jaya";
}

export default function SemuaGaleriPage() {
  useScrollAnimations();

  const { items, isLoading, error } = usePublicVisualContent("galeri");
  const mediaCount = items.reduce(
    (total, item) => total + item.mediaItems.length,
    0
  );
  const mediaSources = useMemo(
    () => items.map((item) => item.mediaUrl),
    [items]
  );
  const markMediaReady = useSiteReady(isLoading, mediaSources);
  const [selectedPhoto, setSelectedPhoto] =
    useState<(typeof items)[number] | null>(null);
  const galleryDialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    if (!selectedPhoto) return;

    const dialog = galleryDialogRef.current;
    if (!dialog) return;

    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";

    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [selectedPhoto]);

  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <div
          className={`container ${styles.heroContent}`}
          data-aos="fade-up"
          data-aos-anchor-placement="center-bottom"
        >
          <Link href="/#galeri" className={styles.backLink}>
            <span className={styles.backIcon} aria-hidden="true">
              <span className={styles.backArrow} />
            </span>
            <span>Kembali ke Beranda</span>
          </Link>

          <div className={styles.eyebrow}>
            <span className={styles.liveDot} aria-hidden="true" />
            DOKUMENTASI KEGIATAN
          </div>
          <h1 className={styles.title}>Galeri Kegiatan</h1>
          <p className={styles.subtitle}>
            Dokumentasi kegiatan dan aktivitas Sansidam Jaya.
          </p>
          <div className={styles.galleryTotal}>
            <strong>{String(mediaCount).padStart(2, "0")}</strong>
            <span>
              <b>Total Foto</b>
              <small>Dokumentasi kegiatan Sansidam Jaya</small>
            </span>
          </div>
        </div>
      </header>

      <div className="container">
        <div className={styles.galleryGrid}>
          {items.map((item, index) => (
            <article
              className={styles.galleryCard}
              key={item.id}
              data-aos="zoom-in"
              data-aos-delay={(index % 4) * 100}
            >
              <button
                type="button"
                className={styles.cardTrigger}
                aria-label={`Perbesar foto: ${getImageLabel(item.assetPath, item.name)}`}
                onClick={() => setSelectedPhoto(item)}
              />
              {item.mediaItems[0]?.contentType === "video/mp4" ? (
                <RemoteVideo
                  src={item.mediaItems[0].url}
                  muted
                  preload="metadata"
                  className={styles.galleryImage}
                  onReady={markMediaReady}
                />
              ) : (
                <RemoteImage
                  src={item.mediaItems[0]?.url ?? item.mediaUrl}
                  alt=""
                  className={styles.galleryImage}
                  loading="eager"
                  onReady={markMediaReady}
                />
              )}
              <div className={styles.galleryContent}>
                <time dateTime={item.created_at}>{formatCreatedAt(item.created_at)}</time>
                <h2>{getImageLabel(item.assetPath, item.name)}</h2>
              </div>
            </article>
          ))}
          {isLoading && (
            <p className={styles.listMessage} role="status">
              Memuat galeri...
            </p>
          )}
          {!isLoading && !error && items.length === 0 && (
            <p className={styles.listMessage}>
              Belum ada foto galeri yang ditambahkan.
            </p>
          )}
          {error && (
            <p className={styles.listMessage} role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
      {selectedPhoto && (
        <dialog
          ref={galleryDialogRef}
          className="gallery-modal"
          aria-label={`Foto galeri: ${getImageLabel(selectedPhoto.assetPath, selectedPhoto.name)}`}
          onClose={() => setSelectedPhoto(null)}
          onCancel={(event) => {
            event.preventDefault();
            galleryDialogRef.current?.close();
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              galleryDialogRef.current?.close();
            }
          }}
        >
          <button
            type="button"
            className="news-modal-close"
            aria-label="Tutup foto"
            autoFocus
            onClick={() => galleryDialogRef.current?.close()}
          >
            ×
          </button>
          <MediaCarousel
            items={selectedPhoto.mediaItems}
            label={`Galeri: ${getImageLabel(selectedPhoto.assetPath, selectedPhoto.name)}`}
          />
        </dialog>
      )}
    </main>
  );
}
