"use client";

import { useState, type TouchEvent } from "react";
import type { MediaAsset } from "@/lib/media-assets";
import RemoteImage, { RemoteVideo } from "./remote-image";
import styles from "./media-carousel.module.css";

export default function MediaCarousel({
  items,
  label,
}: {
  items: MediaAsset[];
  label: string;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  if (items.length === 0) return null;

  const move = (offset: number) => {
    setActiveIndex((current) => (current + offset + items.length) % items.length);
  };
  const media = items[activeIndex % items.length];
  const onTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    setTouchStart(event.touches[0]?.clientX ?? null);
  };
  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    if (touchStart === null) return;
    const distance = event.changedTouches[0]?.clientX;
    if (typeof distance === "number" && Math.abs(distance - touchStart) > 45) {
      move(distance < touchStart ? 1 : -1);
    }
    setTouchStart(null);
  };

  return (
    <div
      className={styles.carousel}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      aria-label={label}
    >
      {media.contentType === "video/mp4" ? (
        <RemoteVideo
          key={media.url}
          src={media.url}
          controls
          playsInline
          className={styles.media}
          aria-label={`${label}, video ${activeIndex + 1}`}
        />
      ) : (
        <RemoteImage
          key={media.url}
          src={media.url}
          alt={`${label}, foto ${activeIndex + 1}`}
          className={styles.media}
        />
      )}
      {items.length > 1 && (
        <>
          <button
            type="button"
            className={`${styles.arrow} ${styles.previous}`}
            onClick={() => move(-1)}
            aria-label="Media sebelumnya"
          >
            ‹
          </button>
          <button
            type="button"
            className={`${styles.arrow} ${styles.next}`}
            onClick={() => move(1)}
            aria-label="Media berikutnya"
          >
            ›
          </button>
          <span className={styles.counter} aria-live="polite">
            {activeIndex + 1} / {items.length}
          </span>
        </>
      )}
    </div>
  );
}
