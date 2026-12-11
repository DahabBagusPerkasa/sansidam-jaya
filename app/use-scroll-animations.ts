"use client";

import { useEffect } from "react";

export function useScrollAnimations() {
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const observer =
      !prefersReducedMotion && "IntersectionObserver" in window
        ? new IntersectionObserver(
            (entries) => {
              entries.forEach((entry) => {
                entry.target.classList.toggle(
                  "aos-animate",
                  entry.isIntersecting
                );
              });
            },
            { rootMargin: "0px 0px -10% 0px", threshold: 0.05 }
          )
        : null;

    const observeTarget = (element: Element) => {
      if (observer) observer.observe(element);
      else element.classList.add("aos-animate");
    };
    const observeTree = (root: ParentNode) => {
      if (root instanceof Element && root.matches("[data-aos]")) {
        observeTarget(root);
      }
      root.querySelectorAll("[data-aos]").forEach(observeTarget);
    };

    observeTree(document);

    const mutations = new MutationObserver((records) => {
      records.forEach((record) => {
        record.addedNodes.forEach((node) => {
          if (node instanceof Element) observeTree(node);
        });
      });
    });
    mutations.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer?.disconnect();
      mutations.disconnect();
    };
  }, []);
}
