"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import styles from "./complaint-widget.module.css";

export default function ComplaintWidget() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [laporan, setLaporan] = useState("");
  const [website, setWebsite] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    textareaRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  if (pathname === "/admin" || pathname === "/super-admin") return null;

  const close = () => {
    setIsOpen(false);
    setMessage("");
  };

  const submitComplaint = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage("");
    setIsSuccess(false);

    try {
      const response = await fetch("/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ laporan, website }),
      });
      const result = (await response.json()) as {
        message?: string;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(result.error || "Pengaduan belum dapat dikirim.");
      }

      setLaporan("");
      setWebsite("");
      setIsSuccess(true);
      setMessage(result.message || "Pengaduan berhasil dikirim.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan. Silakan coba kembali."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <button
        className={styles.launcher}
        type="button"
        aria-label="Buka pengaduan layanan"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => {
          setIsOpen(true);
          setIsSuccess(false);
          setMessage("");
        }}
      >
        <Image src="/images/chat.png" alt="" width={512} height={512} />
        <span>Pengaduan</span>
      </button>

      {isOpen && (
        <div
          className={styles.backdrop}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <section
            className={styles.dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="complaint-title"
          >
            <button
              className={styles.close}
              type="button"
              aria-label="Tutup pengaduan"
              onClick={close}
            >
              ×
            </button>

            <span className={styles.eyebrow}>LAYANAN SANSIDAM JAYA</span>
            <h2 id="complaint-title">Sampaikan pengaduan</h2>
            <p className={styles.description}>
              Laporkan bug atau kendala saat menggunakan website ini. Mohon
              jelaskan langkah atau halaman yang bermasalah.
            </p>

            {isSuccess ? (
              <div className={styles.success} role="status" aria-live="polite">
                <span aria-hidden="true">✓</span>
                <p>{message}</p>
                <button type="button" onClick={close}>
                  Selesai
                </button>
              </div>
            ) : (
              <form className={styles.form} onSubmit={submitComplaint}>
                <label htmlFor="complaint-report">Detail kendala</label>
                <textarea
                  ref={textareaRef}
                  id="complaint-report"
                  name="laporan"
                  value={laporan}
                  onChange={(event) => setLaporan(event.target.value)}
                  placeholder="Ceritakan kendala yang Anda alami..."
                  minLength={10}
                  maxLength={5000}
                  rows={6}
                  required
                />
                <span className={styles.counter}>{laporan.length}/5000</span>

                <label className={styles.honeypot} aria-hidden="true">
                  Website
                  <input
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    value={website}
                    onChange={(event) => setWebsite(event.target.value)}
                  />
                </label>

                {message && (
                  <p className={styles.error} role="alert">
                    {message}
                  </p>
                )}

                <button
                  className={styles.submit}
                  type="submit"
                  disabled={
                    isSubmitting || laporan.trim().length < 10
                  }
                >
                  {isSubmitting ? "Mengirim..." : "Kirim pengaduan"}
                  {!isSubmitting && (
                    <span className={styles.arrowIcon} aria-hidden="true" />
                  )}
                </button>
                <p className={styles.privacy}>
                  Jangan sertakan kata sandi atau informasi rahasia.
                </p>
              </form>
            )}
          </section>
        </div>
      )}
    </>
  );
}
