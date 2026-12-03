"use client";

import { useEffect, useState } from "react";
import type { SocialMediaRecord } from "@/lib/social-media";

export function usePublicSocialMedia() {
  const [items, setItems] = useState<SocialMediaRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/social-media", { cache: "no-store" });
        const result = (await response.json()) as {
          items?: SocialMediaRecord[];
          error?: string;
        };
        if (!response.ok || !Array.isArray(result.items)) {
          throw new Error(result.error || "Media sosial belum dapat dimuat.");
        }
        if (active) {
          setItems(result.items);
          setError("");
        }
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Media sosial belum dapat dimuat."
          );
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void load();
    const intervalId = window.setInterval(() => void load(), 10_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  return { items, isLoading, error };
}
