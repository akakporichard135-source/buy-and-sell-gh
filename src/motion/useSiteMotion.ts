import { useEffect, type RefObject } from "react";

export const SITE_MOTION_TOKENS = {
  easeLuxury: "cubic-bezier(0.22, 1, 0.36, 1)",
  revealDurationMs: 680,
  mediaDurationMs: 740,
  slideDurationMs: 540,
  hoverDurationMs: 440,
  routeDurationMs: 460,
  staggerStepMs: 70,
  maxStaggerMs: 210,
} as const;

export type RevealKind = "heading" | "editorial" | "media";

/**
 * Curated semantic selectors for calm, zero-CLS scroll reveals across all public
 * Buy & Sell GH pages (Homepage, Store, iPhone, Mac, iPad, Watch, AirPods,
 * Accessories, Others, Learn More, and Buy/PDP pages).
 *
 * Intentionally excludes navigation, forms, cart/checkout controls, videos,
 * and sticky buy galleries so shopping and cinematic playback are never delayed.
 */
export const SITE_MOTION_SELECTORS: Record<RevealKind, readonly string[]> = {
  heading: [
    ".store-section-header",
    ".section-heading",
    ".mac-section-header",
    ".ipad-section-header",
    ".iphone-section-head",
    ".watch-section-head",
    ".airpods-centered-heading",
    ".acc-section-heading",
    ".editorial-highlights-heading",
    ".editorial-info-header",
    ".minimal-editorial-assurance-head",
    ".lm-module-header",
    ".lm-curated-head-row",
    ".home-ref-services-heading",
    ".others-hero-header",
  ],
  editorial: [
    ".editorial-chapter",
    ".minimal-editorial-info-card",
    ".lm-finish-stage-card",
    ".home-ref-tile:not(:has(video))",
    ".home-ref-service-card",
    ".mac-split-card",
    ".mac-why-card",
    ".ipad-why-card",
    ".ipad-essential-card",
    ".iphone-why-card",
    ".watch-why-card",
    ".watch-eco-card",
    ".airpods-feature-card",
    ".airpods-assurance-card",
    ".acc-bento-card",
    ".acc-why-card",
    ".store-help-card",
    ".store-difference-bento-card",
    ".bsg-cfg-assurance-box",
  ],
  media: [
    ".store-vibrant-card",
    ".store-editorial-tile",
    ".store-recomm-card",
    ".mac-lineup-card",
    ".mac-catalog-card",
    ".ipad-lineup-card",
    ".ipad-custom-prod-card",
    ".iphone-lineup-card",
    ".watch-lineup-card",
    ".airpods-hero-tile",
    ".lm-compare-card",
    ".lm-curated-card",
    ".product-card",
    ".minimal-editorial-final-art",
  ],
};

const EXCLUDED_ANCESTOR_SELECTOR = [
  "header",
  "nav",
  "form",
  ".admin-shell",
  ".bag-drawer",
  ".apple-buy-swipe-gallery-wrapper",
  ".apple-buy-lightbox-overlay",
  ".home-ref-video-media",
  ".minimal-editorial-hero-video-wrap",
  "[data-motion='off']",
].join(", ");

function shouldSkipElement(el: HTMLElement): boolean {
  if (el.closest(EXCLUDED_ANCESTOR_SELECTOR)) return true;
  if (el.querySelector("video")) return true;
  if (el.dataset.bsgReveal) return true;
  return false;
}

function revealImmediately(el: HTMLElement): void {
  el.classList.add("is-revealed");
  el.style.removeProperty("--bsg-reveal-delay");
}

/**
 * Restrained, Apple-inspired progressive scroll-reveal orchestrator for public pages.
 * - Zero layout shift (only animates composited `opacity` and `transform`)
 * - Never hides above-the-fold LCP content or cinematic videos
 * - Respects `prefers-reduced-motion: reduce` (including live OS preference toggles)
 * - Uses IntersectionObserver + scroll safety pass so fast scrolling never stalls an element
 */
export function useSiteMotion(
  scopeRef: RefObject<HTMLElement | null>,
  pathname: string
): void {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const root = scopeRef.current;
    if (!root) return;

    const mediaQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const revealAllInScope = () => {
      root.querySelectorAll<HTMLElement>("[data-bsg-reveal]").forEach((el) => {
        revealImmediately(el);
      });
    };

    if (mediaQuery?.matches || typeof IntersectionObserver === "undefined") {
      root.setAttribute("data-motion-mode", "reduced");
      revealAllInScope();
      return;
    }

    root.setAttribute("data-motion-mode", "luxury");

    const pending = new Set<HTMLElement>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top <= window.innerHeight * 0.96) {
            const target = entry.target as HTMLElement;
            target.classList.add("is-revealed");
            pending.delete(target);
            observer.unobserve(target);
          }
        }
      },
      {
        rootMargin: "0px 0px -28px 0px",
        threshold: 0.05,
      }
    );

    const registerElements = () => {
      const viewportH = window.innerHeight || 900;
      const foldThreshold = viewportH * 0.94;
      const kinds: RevealKind[] = ["heading", "editorial", "media"];

      for (const kind of kinds) {
        const selector = SITE_MOTION_SELECTORS[kind].join(", ");
        const matched = root.querySelectorAll<HTMLElement>(selector);
        const siblingIndexByParent = new WeakMap<Element, number>();

        matched.forEach((el) => {
          if (shouldSkipElement(el)) return;
          const rect = el.getBoundingClientRect();
          // Skip hidden/collapsed elements and NEVER hide anything already visible above the fold
          // or horizontally off-screen inside horizontal carousels (so sliding a carousel is always instant)
          if (rect.height <= 0 || rect.width <= 0) return;
          const viewportW = window.innerWidth || 1440;
          if (rect.top <= foldThreshold || rect.left >= viewportW) {
            el.dataset.bsgReveal = kind;
            el.classList.add("is-revealed");
            return;
          }

          el.dataset.bsgReveal = kind;
          const parent = el.parentElement;
          if (parent && (kind === "media" || kind === "editorial")) {
            const idx = siblingIndexByParent.get(parent) ?? 0;
            siblingIndexByParent.set(parent, idx + 1);
            const delayMs = Math.min(idx * SITE_MOTION_TOKENS.staggerStepMs, SITE_MOTION_TOKENS.maxStaggerMs);
            if (delayMs > 0) {
              el.style.setProperty("--bsg-reveal-delay", `${delayMs}ms`);
            }
          }

          pending.add(el);
          observer.observe(el);
        });
      }
    };

    const flushVisibleOnScroll = () => {
      if (pending.size === 0) return;
      const thresholdY = (window.innerHeight || 900) * 0.98;
      pending.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top <= thresholdY || rect.bottom <= 0) {
          el.classList.add("is-revealed");
          pending.delete(el);
          observer.unobserve(el);
        }
      });
    };

    let rafId = window.requestAnimationFrame(() => {
      registerElements();
    });

    // Re-scan gently after async CMS / Supabase catalog hydration settles
    const hydrateTimer1 = window.setTimeout(registerElements, 340);
    const hydrateTimer2 = window.setTimeout(() => {
      registerElements();
      flushVisibleOnScroll();
    }, 950);

    const onReducedMotionChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        root.setAttribute("data-motion-mode", "reduced");
        pending.clear();
        observer.disconnect();
        revealAllInScope();
      }
    };

    window.addEventListener("scroll", flushVisibleOnScroll, { passive: true });
    window.addEventListener("resize", flushVisibleOnScroll, { passive: true });
    mediaQuery?.addEventListener?.("change", onReducedMotionChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(hydrateTimer1);
      window.clearTimeout(hydrateTimer2);
      window.removeEventListener("scroll", flushVisibleOnScroll);
      window.removeEventListener("resize", flushVisibleOnScroll);
      mediaQuery?.removeEventListener?.("change", onReducedMotionChange);
      observer.disconnect();
      pending.clear();
    };
  }, [scopeRef, pathname]);
}
