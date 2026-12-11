"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import type { NewsRecord } from "@/lib/news-types";
import type { VisualContentRecord } from "@/lib/visual-content";
import {
  formatNewsDate,
  isNewsVideo,
  NewsLoadErrorPopup,
  NewsMaintenanceOverlay,
  usePublicNews,
} from "./berita/use-public-news";
import { usePublicVisualContent } from "./use-public-visual-content";
import { usePublicSocialMedia } from "./use-public-social-media";
import { useScrollAnimations } from "./use-scroll-animations";
import MediaCarousel from "./media-carousel";
import { useSiteReady } from "./use-site-ready";
import RemoteImage, { RemoteVideo } from "./remote-image";

const navigation = [
  { label: "Beranda", id: "beranda" },
  { label: "Profil", id: "profil" },
  { label: "Tugas dan Fungsi", id: "tugas" },
  { label: "Berita", id: "berita" },
  { label: "Galeri", id: "galeri" },
  { label: "Kontak", id: "kontak" },
];

export default function Home() {
  useScrollAnimations();

  const {
    news: publishedNews,
    isLoading: isLoadingPublishedNews,
    isRefreshing: isRefreshingPublishedNews,
    error: publishedNewsError,
    isErrorDismissed: isPublishedNewsErrorDismissed,
    hasLoadedData: hasLoadedPublishedNews,
    dismissError: dismissPublishedNewsError,
  } = usePublicNews("homepage");
  const {
    items: galleryPhotos,
    isLoading: isLoadingGallery,
    error: galleryError,
  } = usePublicVisualContent("galeri");
  const {
    items: heroImages,
    isLoading: isLoadingHero,
    error: heroError,
  } = usePublicVisualContent("hero");
  const {
    items: socialMedia,
    isLoading: isLoadingSocialMedia,
    error: socialMediaError,
  } = usePublicSocialMedia();
  const visibleGalleryPhotos = useMemo(
    () => galleryPhotos.filter((photo) => photo.show),
    [galleryPhotos]
  );
  const heroSlides = useMemo(
    () =>
      heroImages.flatMap((item) =>
        item.mediaItems.filter((media) => /\.(png|jpe?g)$/i.test(media.path))
      ),
    [heroImages]
  );
  const homeMediaSources = useMemo(
    () =>
      [
        ...heroSlides.map((item) => item.url),
        ...publishedNews.slice(0, 3).map((item) => item.mediaUrl),
        ...visibleGalleryPhotos.slice(0, 4).map((photo) => photo.mediaUrl),
        ...socialMedia.map((item) => item.iconUrl),
      ].filter((source): source is string => Boolean(source)),
    [heroSlides, publishedNews, socialMedia, visibleGalleryPhotos]
  );
  const markHomeMediaReady = useSiteReady(
    isLoadingPublishedNews ||
      isLoadingGallery ||
      isLoadingHero ||
      isLoadingSocialMedia,
    homeMediaSources
  );
  const homepageNews = publishedNews.slice(0, 3);
  const [activeSlide, setActiveSlide] = useState(0);
  const [activeNewsSlide, setActiveNewsSlide] = useState(0);
  const [activeSection, setActiveSection] = useState("beranda");
  const [isScrolled, setIsScrolled] = useState(false);
  const [currentYear, setCurrentYear] = useState<number | null>(null);
  const [selectedNews, setSelectedNews] = useState<NewsRecord | null>(null);
  const [selectedGalleryPhoto, setSelectedGalleryPhoto] =
    useState<VisualContentRecord | null>(null);
  const currentHeroSlide =
    heroSlides.length > 0 ? activeSlide % heroSlides.length : 0;
  const currentNewsSlide =
    homepageNews.length > 0 ? activeNewsSlide % homepageNews.length : 0;

  const pointerStart = useRef<number | null>(null);
  const newsDialogRef = useRef<HTMLDialogElement | null>(null);
  const galleryDialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const timerId = window.setTimeout(
      () => setCurrentYear(new Date().getFullYear()),
      0
    );
    return () => window.clearTimeout(timerId);
  }, []);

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

  useEffect(() => {
    if (!selectedGalleryPhoto) return;

    const dialog = galleryDialogRef.current;
    if (!dialog) return;

    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";

    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [selectedGalleryPhoto]);

  // Slider autoplay
  useEffect(() => {
    if (heroSlides.length < 2) return;
    const interval = setInterval(() => {
      setActiveSlide(
        (current) => (current % heroSlides.length + 1) % heroSlides.length
      );
    }, 3000);

    return () => clearInterval(interval);
  }, [heroSlides.length]);

  useEffect(() => {
    if (homepageNews.length < 2) return;
    const interval = window.setInterval(() => {
      setActiveNewsSlide((current) => (current + 1) % homepageNews.length);
    }, 5000);

    return () => window.clearInterval(interval);
  }, [homepageNews.length]);

  // Active navigation section
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);

      const pageBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 10;

      if (pageBottom) {
        setActiveSection("kontak");
        return;
      }

      const scrollPosition = 160;
      let currentSection = "beranda";

      navigation.forEach((item) => {
        const element = document.getElementById(item.id);

        if (element && element.getBoundingClientRect().top <= scrollPosition) {
          currentSection = item.id;
        }
      });

      setActiveSection(currentSection);
    };

    handleScroll();

    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  // Slider navigation
  const previousSlide = () => {
    if (heroSlides.length < 2) return;
    setActiveSlide(
      (current) =>
      (current % heroSlides.length - 1 + heroSlides.length) %
      heroSlides.length
    );
  };

  const nextSlide = () => {
    if (heroSlides.length < 2) return;
    setActiveSlide((current) => (current % heroSlides.length + 1) % heroSlides.length);
  };

  // Slider swipe
  const handlePointerDown = (event: React.PointerEvent<HTMLElement>) => {
    pointerStart.current = event.clientX;
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLElement>) => {
    if (pointerStart.current === null) return;

    const distance = event.clientX - pointerStart.current;

    if (distance < -50) {
      nextSlide();
    } else if (distance > 50) {
      previousSlide();
    }

    pointerStart.current = null;
  };

  const handlePointerCancel = () => {
    pointerStart.current = null;
  };

  return (
    <main>
      {/* Navigasi */}
      <header className={`navbar ${isScrolled ? "navbar-scrolled" : ""}`}>
        <div className="container nav-container">

          <a
            href="#beranda"
            className="brand"
            data-admin-login-trigger
          >
            <img
              src="/images/logo%201.png"
              alt="Logo Sansidam Jaya"
              className="logo-placeholder"
            />

            <div className="brand-text">
              <strong>SANSIDAM JAYA</strong>
              <span>Sandi dan Siber Kodam Jaya</span>
            </div>
          </a>

          <nav className="nav-links">
            {navigation.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className={activeSection === item.id ? "active" : ""}
                aria-current={
                  activeSection === item.id ? "location" : undefined
                }
              >
                {item.label}
              </a>
            ))}
          </nav>

          <a href="#kontak" className="nav-contact">
            <img
              src="/images/Icon%20Telepon.png"
              alt=""
              className="phone-icon"
            />
            Hubungi Kami
          </a>

          <details className="mobile-menu">
            <summary aria-label="Buka menu navigasi">
              <img
                src="/images/menu.png"
                alt="Menu"
                className="menu-icon"
              />
            </summary>

            <nav>
              {navigation.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className={activeSection === item.id ? "active" : ""}
                  aria-current={
                    activeSection === item.id ? "location" : undefined
                  }
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </details>

        </div>
      </header>


      {/* Hero */}
      <section
        className="hero"
        id="beranda"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >

        <div className="hero-background">
          {heroSlides.map((media, index) => (
            <img
              key={`${media.url}-${index}`}
              src={media.url}
              alt={`Banner Sansidam Jaya ${index + 1}`}
              className={`hero-image ${currentHeroSlide === index ? "active" : ""}`}
              draggable="false"
              onLoad={() => markHomeMediaReady(media.url)}
              onError={() => markHomeMediaReady(media.url)}
            />
          ))}
        </div>

        <div className="container hero-content" data-aos="fade-up">

          <span className="eyebrow">
            SELAMAT DATANG DI WEBSITE RESMI
          </span>

          <h1>
            SANDI DAN SIBER
            <br />
            KODAM JAYA
          </h1>

          <p className="hero-tagline">
            Menjaga Informasi,
            <br />
            Memperkuat Keamanan Digital.
          </p>
          {heroError && (
            <p className="hero-data-error" role="alert">
              Banner belum dapat dimuat.
            </p>
          )}

          <a
            href="#profil"
            className="btn btn-gold"
            onPointerDown={(event) => event.stopPropagation()}
          >
            Mengenal Sansidam Jaya
            <img
              src="/images/arrow-up-right.png"
              alt=""
              className="arrow-icon"
            />
          </a>

          <div
            className="hero-indicator"
            onPointerDown={(event) => event.stopPropagation()}
          >
            {heroSlides.map((media, index) => (
              <button
                key={`${media.url}-${index}`}
                type="button"
                aria-label={`Tampilkan banner ${index + 1}`}
                aria-current={currentHeroSlide === index}
                className={
                  currentHeroSlide === index ? "indicator-active" : ""
                }
                onClick={() => setActiveSlide(index)}
              />
            ))}
          </div>

        </div>

        <div className="hero-bottom-label">
          SATRIA YUDHA WASKITA
        </div>

      </section>


      {/* Profil */}
      <section className="profile-section section" id="profil">
        <div className="container profile-grid">

          <div
            className="profile-image-wrap"
            data-aos="fade-right"
            data-aos-anchor-placement="center-bottom"
          >
            <img
              src="/images/gedung.png"
              alt="Gedung Kodam Jaya"
              className="profile-image"
            />
          </div>

          <div
            className="profile-content"
            data-aos="fade-left"
            data-aos-anchor-placement="center-bottom"
          >

            <span className="section-line" />
            <span className="section-label">TENTANG KAMI</span>

            <h2>Mengenal Sansidam Jaya</h2>

            <p>
              Sandi dan Siber Kodam Jaya merupakan unsur pelaksana
              staf di tingkat Markas Komando Daerah Militer Jaya
              yang berperan dalam pembinaan dan penyelenggaraan
              fungsi persandian untuk mendukung pelaksanaan tugas
              pokok Kodam Jaya.
            </p>

            <a href="#tugas" className="btn btn-gold btn-small">
              Selengkapnya
              <img
                src="/images/arrow-up-right.png"
                alt=""
                className="arrow-icon"
              />
            </a>

          </div>

          <div className="motto-card" data-aos="zoom-in">
            <span>MOTTO KODAM JAYA</span>

            <h3>
              ANEKA DAYA
              <br />
              TUNGGAL BHAKTI
            </h3>

            <p>
              Beraneka Macam Kekuatan
              <br />
              Satu Pengabdian.
            </p>

          </div>

        </div>
      </section>


      {/* Tugas dan fungsi */}
      <section className="duties-section section" id="tugas">
        <div className="container duties-grid">

          <div className="duties-intro" data-aos="fade-up">

            <span className="section-line" />
            <span className="section-label">
              PERAN DAN TANGGUNG JAWAB
            </span>

            <h2>Tugas dan Fungsi</h2>

            <p>
              Mengenal bidang persandian dan keamanan informasi
              yang menjadi bagian dari peran Sansidam Jaya.
            </p>

            <a href="#berita" className="btn btn-gold">
              Pelajari Lebih Lanjut
              <img
                src="/images/arrow-up-right.png"
                alt=""
                className="arrow-icon"
              />
            </a>

          </div>

          <div className="duty-card" data-aos="zoom-in-up" data-aos-delay="100">

            <img
              src="/images/persandian-icon.png"
              alt=""
              className="duty-icon"
            />

            <h3>Persandian</h3>

            <p>
              Pembinaan dan penyelenggaraan fungsi persandian
              dalam mendukung keamanan informasi.
            </p>

            <a href="#kontak" aria-label="Informasi persandian">
              <img
                src="/images/arrow-right.png"
                alt=""
                className="arrow-icon"
              />
            </a>

          </div>

          <div className="duty-card" data-aos="zoom-in-up" data-aos-delay="200">

            <img
              src="/images/siber-icon.png"
              alt=""
              className="duty-icon"
            />

            <h3>Keamanan Siber</h3>

            <p>
              Pengenalan bidang keamanan informasi dan
              perlindungan ruang siber.
            </p>

            <a href="#kontak" aria-label="Informasi keamanan siber">
              <img
                src="/images/arrow-right.png"
                alt=""
                className="arrow-icon"
              />
            </a>

          </div>

        </div>
      </section>


      {/* Berita */}
      <section className="news-section section" id="berita">
        <div className="container">

          <div
            className="section-heading"
            data-aos="fade-up"
            data-aos-anchor-placement="center-bottom"
          >

            <div>
              <span className="section-line" />
              <span className="section-label">
                INFORMASI TERKINI
              </span>

              <h2>Berita dan Kegiatan</h2>

              <p>
                Informasi dan dokumentasi kegiatan Sansidam Jaya.
              </p>
            </div>

            <a
              href="/berita/semua-berita"
              className="btn btn-outline news-all-link"
            >
              Lihat Semua Berita
              <svg
                className="news-all-arrow"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M7 17 17 7M7 7h10v10" />
              </svg>
            </a>

          </div>

          <div
            className="news-grid"
            aria-busy={isRefreshingPublishedNews}
          >

            <div
              className="news-slider"
              style={{ transform: `translateX(-${currentNewsSlide * 100}%)` }}
            >
              {homepageNews.map((item, index) => (
                <article
                  className="news-card"
                  key={item.id}
                  data-aos={index % 2 === 0 ? "fade-up" : "zoom-in-up"}
                  data-aos-delay={index * 100}
                >
                  <button
                    type="button"
                    className="news-card-trigger"
                    aria-label={`Buka berita: ${item.judul}`}
                    onClick={() => setSelectedNews(item)}
                  />

                  {item.mediaUrl ? (
                    isNewsVideo(item) ? (
                      <RemoteVideo
                        src={item.mediaUrl}
                        muted
                        preload="metadata"
                        aria-label={`Video berita ${index + 1}`}
                        className="news-image"
                        frameStyle={{ aspectRatio: "4 / 3" }}
                        onReady={markHomeMediaReady}
                      />
                    ) : (
                      <RemoteImage
                        src={item.mediaUrl}
                        alt={`Foto berita ${index + 1}`}
                        className="news-image"
                        loading="eager"
                        onReady={markHomeMediaReady}
                      />
                    )
                  ) : (
                    <div className="news-image news-image-placeholder">
                      Tanpa media
                    </div>
                  )}

                  <div className="news-content">
                    <span className="news-date">
                      {formatNewsDate(item.tanggal_berita)}
                    </span>
                    <div className="news-labels">
                      <span className="news-category">{item.kategori}</span>
                      {item.badge && (
                        <span className="news-badge">{item.badge}</span>
                      )}
                    </div>

                    <h3>{item.judul}</h3>

                    <span className="news-card-arrow" aria-hidden="true">
                      <Image
                        src="/images/arrow-up-right.png"
                        alt=""
                        className="arrow-icon"
                        width={16}
                        height={16}
                      />
                    </span>
                  </div>
                </article>
              ))}
            </div>

            {homepageNews.length > 1 && (
              <div className="news-pagination" aria-label="Pilih berita">
                {homepageNews.map((item, index) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={`Tampilkan berita ${index + 1}`}
                    aria-current={currentNewsSlide === index}
                    className={currentNewsSlide === index ? "active" : ""}
                    onClick={() => setActiveNewsSlide(index)}
                  />
                ))}
              </div>
            )}

            {hasLoadedPublishedNews &&
              publishedNews.length === 0 && (
                <p className="news-empty">
                  Belum ada berita yang ditampilkan.
                </p>
              )}
            {isRefreshingPublishedNews && <NewsMaintenanceOverlay />}
            {isLoadingPublishedNews && (
              <p className="news-empty" role="status">
                Memuat berita...
              </p>
            )}
            {publishedNewsError && isPublishedNewsErrorDismissed && (
              <p className="news-empty" role="alert">
                Berita belum dapat dimuat. Sistem akan mencoba kembali otomatis.
              </p>
            )}

          </div>

        </div>
      </section>

      {selectedNews && (
        <dialog
          ref={newsDialogRef}
          className="news-modal"
          aria-labelledby="news-modal-title"
          onClose={() => setSelectedNews(null)}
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
            <time
              className="news-date"
              dateTime={selectedNews.tanggal_berita}
            >
              {formatNewsDate(selectedNews.tanggal_berita)}
            </time>
            <h2 id="news-modal-title">{selectedNews.judul}</h2>
            <p>{selectedNews.isi}</p>
          </div>
        </dialog>
      )}
      <NewsLoadErrorPopup
        message={isPublishedNewsErrorDismissed ? "" : publishedNewsError}
        onClose={dismissPublishedNewsError}
      />

      {selectedGalleryPhoto && (
        <dialog
          ref={galleryDialogRef}
          className="gallery-modal"
          aria-label={selectedGalleryPhoto.name || "Dokumentasi kegiatan Sansidam Jaya"}
          onClose={() => setSelectedGalleryPhoto(null)}
          onCancel={(event) => {
            event.preventDefault();
            galleryDialogRef.current?.close();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              galleryDialogRef.current?.close();
            }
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
            items={selectedGalleryPhoto.mediaItems}
            label={selectedGalleryPhoto.name || "Dokumentasi kegiatan Sansidam Jaya"}
          />
        </dialog>
      )}

      {/* Galeri */}
      <section className="gallery-section section" id="galeri">
        <div className="container gallery-layout">

          <div className="gallery-intro" data-aos="fade-right">

            <span className="section-line" />
            <span className="section-label">DOKUMENTASI</span>

            <h2>Galeri Kegiatan</h2>

            <p>
              Dokumentasi kegiatan dan aktivitas Sansidam Jaya.
            </p>

            <a href="/galeri/semua-galeri" className="btn btn-gold btn-small">
              Lihat Galeri
              <img
                src="/images/arrow-up-right.png"
                alt=""
                className="arrow-icon"
              />
            </a>

          </div>

          <div className="gallery-grid">

            {visibleGalleryPhotos.slice(0, 4).map((photo, index) => (
              <button
                key={photo.id}
                type="button"
                className="gallery-image-trigger"
                data-aos="zoom-in"
                data-aos-delay={index * 80}
                aria-label={`Perbesar ${photo.name || `dokumentasi kegiatan ${index + 1}`}`}
                onClick={() => setSelectedGalleryPhoto(photo)}
              >
                {photo.mediaItems[0]?.contentType === "video/mp4" ? (
                  <RemoteVideo
                    src={photo.mediaItems[0].url}
                    muted
                    preload="metadata"
                    className="gallery-image"
                    onReady={markHomeMediaReady}
                  />
                ) : (
                  <RemoteImage
                    src={photo.mediaItems[0]?.url ?? photo.mediaUrl}
                    alt={photo.name || `Dokumentasi kegiatan ${index + 1}`}
                    className="gallery-image"
                    loading="eager"
                    onReady={markHomeMediaReady}
                  />
                )}
              </button>
            ))}
            {isLoadingGallery && (
              <p className="gallery-data-message" role="status">
                Memuat galeri...
              </p>
            )}
            {!isLoadingGallery &&
              !galleryError &&
              visibleGalleryPhotos.length === 0 && (
              <p className="gallery-data-message">
                Belum ada foto galeri yang ditambahkan.
              </p>
              )}
            {galleryError && (
              <p className="gallery-data-message" role="alert">
                Galeri belum dapat dimuat.
              </p>
            )}

          </div>

        </div>
      </section>


      {/* Kontak */}
      <footer className="footer" id="kontak">
        <div className="container footer-grid">

          <div className="footer-brand">

            <strong>SANSIDAM JAYA</strong>
            <span>Sandi dan Siber Kodam Jaya</span>

            <p>
              Berkomitmen dalam mendukung keamanan informasi
              untuk menunjang pelaksanaan tugas Kodam Jaya.
            </p>

          </div>

          <div className="footer-column">

            <h3>Navigasi</h3>

            <a href="#beranda">Beranda</a>
            <a href="#profil">Profil</a>
            <a href="#tugas">Tugas dan Fungsi</a>
            <a href="#berita">Berita</a>
            <a href="#galeri">Galeri</a>

          </div>

          <div className="footer-column">

            <h3>Informasi</h3>

            <p>
              <strong>Alamat:</strong>
              <br />
              <a
                href="https://www.google.com/maps/search/?api=1&query=Markas+Kodam+Jaya%2C+Jl.+Mayor+Jendral+Sutoyo+No.+5%2C+Cawang%2C+Kramat+Jati%2C+Jakarta+Timur+13630"
                target="_blank"
                rel="noopener noreferrer"
              >
                Markas Kodam Jaya, Jl. Mayor Jendral Sutoyo No. 5, RT. 7/RW.
                7, Cawang, Kecamatan Kramat Jati, Kota Jakarta Timur, Daerah
                Khusus Ibukota Jakarta 13630
              </a>
            </p>
            <p>
              <strong>Email Utama Kodam Jaya:</strong>
              <br />
              <a href="mailto:kodamjayajayakarta@gmail.com">
                kodamjayajayakarta@gmail.com
              </a>
            </p>
            <p>
              <strong>Telepon:</strong>
              <br />
              <a href="tel:+62218093100">(021) 809-3100</a>
              <br />
              Telepon umum Kodam Jaya
            </p>

          </div>

          <div className="footer-column">

            <h3>Media Sosial</h3>

            {socialMedia.map((item) => (
              <a
                key={item.id}
                className="footer-social-link"
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Media sosial Sansidam Jaya: ${item.link}`}
              >
                <RemoteImage
                  src={item.iconUrl}
                  alt=""
                  className="footer-social-icon"
                  loading="eager"
                  frameStyle={{
                    width: 22,
                    height: 22,
                    flex: "0 0 auto",
                    background: "transparent",
                  }}
                  onReady={markHomeMediaReady}
                />
                <span>{new URL(item.link).hostname.replace(/^www\./, "")}</span>
              </a>
            ))}
            {isLoadingSocialMedia && (
              <span className="footer-data-message" role="status">
                Memuat media sosial...
              </span>
            )}
            {socialMediaError && !isLoadingSocialMedia && (
              <span className="footer-data-message" role="alert">
                Media sosial belum dapat dimuat.
              </span>
            )}

          </div>

        </div>

        <div className="footer-bottom">
          <p>
            © {currentYear ?? ""} Sansidam Jaya. Hak Cipta Dilindungi.
          </p>
        </div>

      </footer>

    </main>
  );
}