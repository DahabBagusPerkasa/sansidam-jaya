"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import type { NewsRecord } from "@/lib/news-types";
import RemoteImage, { RemoteVideo } from "../../remote-image";
import MediaCarousel from "../../media-carousel";
import { useSiteReady } from "../../use-site-ready";
import { useScrollAnimations } from "../../use-scroll-animations";
import {
  formatNewsDate,
  isNewsVideo,
  NewsLoadErrorPopup,
  NewsMaintenanceOverlay,
  usePublicNews,
} from "../use-public-news";
import styles from "./semua-berita.module.css";

export default function SemuaBeritaPage() {
  useScrollAnimations();

  const {
    news,
    isLoading,
    isRefreshing,
    error,
    isErrorDismissed,
    hasLoadedData,
    dismissError,
  } = usePublicNews();
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [selectedNews, setSelectedNews] = useState<NewsRecord | null>(null);
  const newsDialogRef = useRef<HTMLDialogElement | null>(null);
  const categories = [...new Set(news.map((item) => item.kategori.trim()).filter(Boolean))]
    .sort((left, right) => left.localeCompare(right, "id"));
  const filteredNews = useMemo(
    () =>
      selectedCategory === null
        ? news
        : news.filter((item) => item.kategori.trim() === selectedCategory),
    [news, selectedCategory]
  );
  const mediaSources = useMemo(
    () =>
      filteredNews
        .map((item) => item.mediaUrl)
        .filter((source): source is string => Boolean(source)),
    [filteredNews]
  );
  const markMediaReady = useSiteReady(isLoading, mediaSources);

  useEffect(() => {
    if (!selectedNews) return;

    const dialog = newsDialogRef.current;
    if (!dialog) return;

    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";

    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [selectedNews]);

  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <div
          className={`container ${styles.heroContent}`}
          data-aos="fade-up"
          data-aos-anchor-placement="center-bottom"
        >
          <Link href="/#berita" className={styles.backLink}>
            <span className={styles.backIcon} aria-hidden="true">
              <span className={styles.backArrow} />
            </span>
            <span>Kembali ke Beranda</span>
          </Link>

          <div className={styles.eyebrow}>
            <span className={styles.liveDot} aria-hidden="true" />
            INFORMASI TERKINI
          </div>
          <h1 className={styles.title}>Berita dan Kegiatan</h1>
          <p className={styles.subtitle}>
            Informasi, dokumentasi, dan kabar terbaru dari Sansidam Jaya.
          </p>
          <div className={styles.newsTotal}>
            <strong>{String(news.length).padStart(2, "0")}</strong>
            <span>
              <b>Total Berita</b>
              <small>Dokumentasi kegiatan Sansidam Jaya</small>
            </span>
          </div>
        </div>
      </header>

      <div className="container">
        {categories.length > 0 && (
          <div className={styles.categoryToolbar}>
            <button
              type="button"
              className={styles.filterToggle}
              aria-expanded={isFilterOpen}
              aria-controls="news-category-filters"
              onClick={() => setIsFilterOpen((open) => !open)}
            >
              <Image src="/images/filter.png" alt="" width={22} height={22} />
              <span>Filter: {selectedCategory ?? "Semua"}</span>
              <span className={styles.filterChevron} aria-hidden="true">
                {isFilterOpen ? "−" : "+"}
              </span>
            </button>
            <nav
              id="news-category-filters"
              className={`${styles.categoryFilters} ${
                isFilterOpen ? styles.categoryFiltersOpen : ""
              }`}
              aria-label="Filter berita berdasarkan kategori"
            >
              <button
                type="button"
                className={selectedCategory === null ? styles.activeFilter : ""}
                aria-pressed={selectedCategory === null}
                onClick={() => {
                  setSelectedCategory(null);
                  setIsFilterOpen(false);
                }}
              >
                Semua
              </button>
              {categories.map((category) => (
                <button
                  type="button"
                  key={category}
                  className={selectedCategory === category ? styles.activeFilter : ""}
                  aria-pressed={selectedCategory === category}
                  onClick={() => {
                    setSelectedCategory(category);
                    setIsFilterOpen(false);
                  }}
                >
                  {category}
                </button>
              ))}
            </nav>
          </div>
        )}
        <div
          className={styles.newsList}
          aria-busy={isRefreshing}
        >
          {filteredNews.map((item, index) => (
            <article
              className={styles.newsCard}
              key={item.id}
              data-aos={index % 2 === 0 ? "fade-up" : "zoom-in-up"}
              data-aos-delay={(index % 3) * 100}
            >
              <button
                type="button"
                className={styles.cardTrigger}
                aria-label={`Buka berita: ${item.judul}`}
                onClick={() => setSelectedNews(item)}
              />
              <div
                className={styles.newsImage}
                aria-hidden="true"
              >
                {item.mediaUrl ? (
                  isNewsVideo(item) ? (
                    <RemoteVideo
                      src={item.mediaUrl}
                      muted
                      preload="metadata"
                      frameStyle={{ height: "100%" }}
                      onReady={markMediaReady}
                    />
                  ) : (
                    <RemoteImage
                      src={item.mediaUrl}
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
              <div className={styles.newsContent}>
                <div className={styles.newsMeta}>
                  <span className={styles.category}>{item.kategori}</span>
                  <time dateTime={item.tanggal_berita}>
                    {formatNewsDate(item.tanggal_berita)}
                  </time>
                  {item.badge && (
                    <span className={styles.badge}>{item.badge}</span>
                  )}
                </div>
                <h2 className={styles.newsTitle}>{item.judul}</h2>
                <span className={styles.cardDivider} aria-hidden="true" />
                <p className={styles.newsDescription}>{item.isi}</p>
              </div>
            </article>
          ))}
          {isLoading && (
            <p className={styles.listMessage} role="status">
              Memuat berita...
            </p>
          )}
          {hasLoadedData && news.length === 0 && (
            <p className={styles.listMessage}>Belum ada berita yang ditampilkan.</p>
          )}
          {hasLoadedData &&
            news.length > 0 &&
            filteredNews.length === 0 && (
              <p className={styles.listMessage}>
                Tidak ada berita dalam kategori ini.
              </p>
            )}
          {error && isErrorDismissed && (
            <p className={styles.listMessage} role="alert">
              Berita belum dapat dimuat. Sistem akan mencoba kembali otomatis.
            </p>
          )}
          {isRefreshing && <NewsMaintenanceOverlay />}
        </div>
      </div>
      {selectedNews && (
        <dialog
            ref={newsDialogRef}
            className="news-modal"
            aria-labelledby="all-news-modal-title"
            onClose={() => setSelectedNews(null)}
            onCancel={(event) => {
              event.preventDefault();
              newsDialogRef.current?.close();
            }}
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                newsDialogRef.current?.close();
              }
            }}
        >
            <button
              type="button"
              className="news-modal-close"
              aria-label="Tutup berita"
              autoFocus
              onClick={() => newsDialogRef.current?.close()}
            >
              ×
            </button>
            <MediaCarousel
              items={selectedNews.mediaItems}
              label={`Media berita: ${selectedNews.judul}`}
            />
            <div className="news-modal-content">
              <div className={styles.modalMeta}>
                <span className={styles.category}>{selectedNews.kategori}</span>
                <time dateTime={selectedNews.tanggal_berita}>
                  {formatNewsDate(selectedNews.tanggal_berita)}
                </time>
                {selectedNews.badge && (
                  <span className={styles.badge}>{selectedNews.badge}</span>
                )}
              </div>
              <h2 id="all-news-modal-title">{selectedNews.judul}</h2>
              <p>{selectedNews.isi}</p>
            </div>
        </dialog>
      )}
      <NewsLoadErrorPopup
        message={isErrorDismissed ? "" : error}
        onClose={dismissError}
      />
    </main>
  );
}
