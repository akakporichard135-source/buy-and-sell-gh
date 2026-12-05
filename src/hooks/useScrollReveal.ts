import { useEffect, useRef, useState } from "react";

/**
 * Lightweight, zero-CLS scroll-reveal hook using IntersectionObserver.
 * Respects `prefers-reduced-motion: reduce` and immediately shows content if unsupported.
 */
export function useScrollReveal<T extends HTMLElement = HTMLElement>(rootMargin = "0px 0px -40px 0px") {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return true;
    if (!("IntersectionObserver" in window)) return true;
    return false;
  });

  useEffect(() => {
    if (visible) return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin, threshold: 0.05 }
    );
    observer.observe(node);
    // Safety fallback so content is never permanently hidden on headless/tall layouts
    const safety = window.setTimeout(() => setVisible(true), 1200);
    return () => {
      observer.disconnect();
      window.clearTimeout(safety);
    };
  }, [visible, rootMargin]);

  return { ref, visible };
}
