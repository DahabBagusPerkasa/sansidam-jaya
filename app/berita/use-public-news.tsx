"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import type { NewsRecord } from "@/lib/news-types";
import styles from "./news-status.module.css";

const POLL_INTERVAL_MS = 10_000;
const UPDATE_DISPLAY_MS = 900;

export function formatNewsDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function isNewsVideo(item: Pick<NewsRecord, "konten" | "mediaUrl">) {
  return /\.mp4(?:$|\?)/i.test(item.mediaUrl || item.konten || "");
}

export function usePublicNews(scope: "all" | "homepage" = "all") {
  const [news, setNews] = useState<NewsRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [isErrorDismissed, setIsErrorDismissed] = useState(false);
  const [hasLoadedData, setHasLoadedData] = useState(false);
  const dataSnapshot = useRef<string | null>(null);
  const errorDismissed = useRef(false);
  const endpoint = scope === "homepage" ? "/api/news?homepage=true" : "/api/news";

  useEffect(() => {
    let active = true;
    let firstRequest = true;
    let updateTimeout: number | undefined;

    const load = async () => {
      try {
        const response = await fetch(endpoint, { cache: "no-store" });
        const result = (await response.json()) as {
          news?: NewsRecord[];
          error?: string;
        };
        if (!response.ok || !Array.isArray(result.news)) {
          throw new Error(result.error || "Berita belum dapat dimuat.");
        }

        if (!active) return;
        const receivedNews = result.news;
        const snapshot = JSON.stringify(receivedNews);
        errorDismissed.current = false;
        setIsErrorDismissed(false);
        setError("");

        if (dataSnapshot.current === null) {
          dataSnapshot.current = snapshot;
          setNews(receivedNews);
          setHasLoadedData(true);
        } else if (dataSnapshot.current !== snapshot) {
          dataSnapshot.current = snapshot;
          setIsRefreshing(true);
          if (updateTimeout !== undefined) {
            window.clearTimeout(updateTimeout);
          }
          updateTimeout = window.setTimeout(() => {
            if (!active) return;
            setNews(receivedNews);
            setIsRefreshing(false);
          }, UPDATE_DISPLAY_MS);
        }
      } catch (loadError) {
        console.error("Could not load public news.", loadError);
        if (active && dataSnapshot.current === null && !errorDismissed.current) {
          setIsErrorDismissed(false);
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Berita belum dapat dimuat."
          );
        }
      } finally {
        if (active && firstRequest) {
          firstRequest = false;
          setIsLoading(false);
        }
      }
    };

    void Promise.resolve().then(load);
    const intervalId = window.setInterval(() => void load(), POLL_INTERVAL_MS);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      if (updateTimeout !== undefined) window.clearTimeout(updateTimeout);
    };
  }, [endpoint]);

  const dismissError = useCallback(() => {
    errorDismissed.current = true;
    setIsErrorDismissed(true);
  }, []);

  return {
    news,
    isLoading,
    isRefreshing,
    error,
    isErrorDismissed,
    hasLoadedData,
    dismissError,
  };
}

export function NewsMaintenanceOverlay() {
  return (
    <div className={styles.maintenanceOverlay} role="status" aria-live="polite">
      <Image
        src="/images/maintenance.png"
        alt=""
        width={180}
        height={180}
        className={styles.maintenanceLogo}
      />
      <span>Memperbarui berita...</span>
    </div>
  );
}

export function NewsLoadErrorPopup({
  message,
  onClose,
}: {
  message: string;
  onClose: () => void;
}) {
  if (!message) return null;

  return (
    <div className={styles.errorBackdrop} role="presentation">
      <section
        className={styles.errorDialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="news-load-error-title"
        aria-describedby="news-load-error-message"
      >
        <span className={styles.errorIcon} aria-hidden="true">!</span>
        <h2 id="news-load-error-title">Berita belum dapat dimuat</h2>
        <p id="news-load-error-message">{message}</p>
        <button type="button" onClick={onClose} autoFocus>
          Mengerti
        </button>
      </section>
    </div>
  );
}
