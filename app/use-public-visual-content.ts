"use client";

import { useEffect, useRef, useState } from "react";
import type {
  VisualCollection,
  VisualContentRecord,
} from "@/lib/visual-content";

export function usePublicVisualContent(collection: VisualCollection) {
  const [items, setItems] = useState<VisualContentRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const dataSnapshot = useRef<string | null>(null);

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const response = await fetch(`/api/content/${collection}`, {
          cache: "no-store",
        });
        const result = (await response.json()) as {
          items?: VisualContentRecord[];
          error?: string;
        };
        if (!response.ok || !Array.isArray(result.items)) {
          throw new Error(result.error || `Konten ${collection} belum dimuat.`);
        }
        if (active) {
          const snapshot = JSON.stringify(result.items);
          if (dataSnapshot.current !== snapshot) {
            dataSnapshot.current = snapshot;
            setItems(result.items);
          }
          setError("");
        }
      } catch (loadError) {
        console.error(`Could not load public ${collection} content.`, loadError);
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : `Konten ${collection} belum dapat dimuat.`
          );
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void Promise.resolve().then(load);
    const intervalId = window.setInterval(() => void load(), 10_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [collection]);

  return { items, isLoading, error };
}
