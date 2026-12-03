"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { SITE_READY_EVENT } from "./use-site-ready";

const RADAR_CYCLE_MS = 3_000;

export default function SiteLoader() {
  const pathname = usePathname();

  return <RadarLoader key={pathname} pathname={pathname} />;
}

function RadarLoader({ pathname }: { pathname: string }) {
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let pageReady = false;
    let pageAssetsLoaded = document.readyState === "complete";
    let radarCycleFinished = false;

    const hideWhenReady = () => {
      if (pageReady && pageAssetsLoaded && radarCycleFinished) {
        setIsLoading(false);
      }
    };
    const handlePageReady = () => {
      pageReady = true;
      hideWhenReady();
    };
    const handleWindowLoad = () => {
      pageAssetsLoaded = true;
      hideWhenReady();
    };
    const radarCycleDuration = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches
      ? 700
      : RADAR_CYCLE_MS;
    const cycleTimer = window.setTimeout(() => {
      radarCycleFinished = true;
      hideWhenReady();
    }, radarCycleDuration);

    window.addEventListener(SITE_READY_EVENT, handlePageReady, { once: true });
    if (!pageAssetsLoaded) {
      window.addEventListener("load", handleWindowLoad, { once: true });
    }

    return () => {
      window.clearTimeout(cycleTimer);
      window.removeEventListener(SITE_READY_EVENT, handlePageReady);
      window.removeEventListener("load", handleWindowLoad);
    };
  }, [pathname]);

  return (
    <div
      className={`radar-loader ${isLoading ? "" : "radar-loader-hidden"}`}
      aria-hidden="true"
    >
      <div className="radar">
        <div className="radar-circle radar-circle-1" />
        <div className="radar-circle radar-circle-2" />
        <div className="radar-circle radar-circle-3" />

        <div className="radar-cross radar-cross-horizontal" />
        <div className="radar-cross radar-cross-vertical" />
        <div className="radar-sweep" />
        <div className="radar-center" />

        <span className="radar-dot radar-dot-1" />
        <span className="radar-dot radar-dot-2" />
        <span className="radar-dot radar-dot-3" />
      </div>
    </div>
  );
}
