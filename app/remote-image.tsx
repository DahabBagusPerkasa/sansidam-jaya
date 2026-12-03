"use client";

/* eslint-disable @next/next/no-img-element */

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ImgHTMLAttributes,
  type VideoHTMLAttributes,
} from "react";
import styles from "./remote-image.module.css";

type Props = Omit<
  ImgHTMLAttributes<HTMLImageElement>,
  "onLoad" | "onError" | "src" | "alt"
> & {
  src: string;
  alt: string;
  frameClassName?: string;
  frameStyle?: CSSProperties;
  onReady?: (src: string) => void;
};

export default function RemoteImage({
  src,
  alt,
  className,
  frameClassName,
  frameStyle,
  onReady,
  ...imageProps
}: Props) {
  const imageRef = useRef<HTMLImageElement>(null);
  const [loadedSource, setLoadedSource] = useState<string | undefined>();
  const [failedSource, setFailedSource] = useState<string | undefined>();
  const status =
    failedSource === src ? "error" : loadedSource === src ? "loaded" : "loading";

  useEffect(() => {
    if (!src) return;
    const image = imageRef.current;
    if (image?.complete) {
      queueMicrotask(() => {
        if (image.naturalWidth > 0) setLoadedSource(src);
        else setFailedSource(src);
        onReady?.(src);
      });
    }
  }, [onReady, src]);

  return (
    <span
      className={`${styles.frame} ${frameClassName || ""}`}
      data-media-state={status}
      style={frameStyle}
    >
      {status === "loading" && (
        <span className={styles.loading} role="status" aria-label="Memuat gambar" />
      )}
      {status === "error" && (
        <span className={styles.error} role="img" aria-label={`Gambar tidak dapat dimuat: ${alt}`} />
      )}
      <img
        {...imageProps}
        ref={imageRef}
        src={src}
        alt={alt}
        className={`${styles.image} ${className || ""}`}
        onLoad={() => {
          setLoadedSource(src);
          onReady?.(src);
        }}
        onError={() => {
          setFailedSource(src);
          onReady?.(src);
        }}
      />
    </span>
  );
}

export function RemoteVideo({
  src,
  className,
  frameClassName,
  frameStyle,
  onReady,
  ...videoProps
}: Omit<
  VideoHTMLAttributes<HTMLVideoElement>,
  "onLoadedData" | "onError" | "src"
> & {
  src: string;
  frameClassName?: string;
  frameStyle?: CSSProperties;
  onReady?: (src: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [loadedSource, setLoadedSource] = useState<string | undefined>();
  const [failedSource, setFailedSource] = useState<string | undefined>();
  const status =
    failedSource === src ? "error" : loadedSource === src ? "loaded" : "loading";

  useEffect(() => {
    if (!src) return;
    const video = videoRef.current;
    if (video?.readyState && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      queueMicrotask(() => {
        setLoadedSource(src);
        onReady?.(src);
      });
    }
  }, [onReady, src]);

  return (
    <span
      className={`${styles.frame} ${frameClassName || ""}`}
      data-media-state={status}
      style={frameStyle}
    >
      {status === "loading" && (
        <span className={styles.loading} role="status" aria-label="Memuat video" />
      )}
      {status === "error" && (
        <span className={styles.error} role="img" aria-label="Video tidak dapat dimuat" />
      )}
      <video
        {...videoProps}
        ref={videoRef}
        src={src}
        className={`${styles.image} ${className || ""}`}
        onLoadedData={() => {
          setLoadedSource(src);
          onReady?.(src);
        }}
        onError={() => {
          setFailedSource(src);
          onReady?.(src);
        }}
      />
    </span>
  );
}
