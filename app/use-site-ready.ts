"use client";

import { useCallback, useEffect, useState } from "react";

export const SITE_READY_EVENT = "sansidam:page-ready";
const NO_MEDIA_SOURCES: readonly string[] = [];

export function notifySiteReady() {
  window.dispatchEvent(new Event(SITE_READY_EVENT));
}

export function useSiteReady(
  isLoading: boolean,
  sources: readonly string[] = NO_MEDIA_SOURCES
) {
  const [readySources, setReadySources] = useState<Set<string>>(
    () => new Set()
  );
  const markSourceReady = useCallback((src: string) => {
    setReadySources((current) => {
      if (current.has(src)) return current;
      const next = new Set(current);
      next.add(src);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!isLoading && sources.every((source) => readySources.has(source))) {
      notifySiteReady();
    }
  }, [isLoading, readySources, sources]);

  return markSourceReady;
}
