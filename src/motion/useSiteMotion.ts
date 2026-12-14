import { useEffect, type RefObject } from "react";

export const SITE_MOTION_TOKENS = {
  easeCinema: "cubic-bezier(0.16, 1, 0.3, 1)",
  easeLuxury: "cubic-bezier(0.22, 1, 0.36, 1)",
  easeSpring: "cubic-bezier(0.32, 0.72, 0, 1)",
  revealDurationMs: 760,
  mediaDurationMs: 840,
  heroZoomDurationMs: 3800,
  slideDurationMs: 560,
  hoverDurationMs: 520,
  routeDurationMs: 460,
  staggerStepMs: 80,
  maxStaggerMs: 240,
  parallaxDesktopMaxPx: 10,
  parallaxMobileMaxPx: 5,
} as const;

export type RevealKind = "heading" | "editorial" | "media";

/**
 * Curated semantic selectors for calm, zero-CLS scroll reveals across all public
 * Buy & Sell GH pages (Homepage, Store, iPhone, Mac, iPad, Watch, AirPods,
 * Accessories, Others, Learn More, and Buy/PDP pages).
 *
 * Intentionally excludes navigation, forms, search/filter inputs, cart/checkout
 * controls, cinematic videos, and sticky buy galleries so shopping and video
 * playback are never delayed.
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
    ".home-ref-hero:not([data-media-mode='video']):not(:has(video)) .home-ref-copy",
    ".home-ref-tile:not([data-media-mode='video']):not(:has(video))",
    ".home-ref-service-card",
    ".editorial-chapter-copy",
    ".minimal-editorial-info-card",
    ".minimal-editorial-assurance-card",
    ".minimal-editorial-final",
    ".lm-finish-stage-card",
    ".lm-tab-panel",
    ".learn-more-extra-section",
    ".mac-story-preorder",
    ".pdp-info-card",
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
    ".apple-buy-feature-card",
    ".apple-buy-whats-in-box",
  ],
  media: [
    ".home-ref-hero:not([data-media-mode='video']):not(:has(video)) .home-ref-hero-image",
    ".home-ref-custom-gallery-item",
    ".editorial-chapter-art",
    ".minimal-editorial-final-media",
    ".minimal-editorial-final-art",
    ".learn-more-extra-image",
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
    ".store-product-card",
  ],
};

/**
 * Large non-video hero photography that receives a serene one-shot slow-motion
 * dolly-out settle (`scale: 1.04 -> 1.0` over ~3.8s) on entrance.
 * Uses CSS individual `scale` so Admin CMS inline `transform` stays untouched.
 */
export const CINEMATIC_HERO_SELECTORS: readonly string[] = [
  ".home-ref-hero[data-media-mode='image'] .home-ref-hero-image:not(video)",
  ".minimal-editorial-hero-image:not(video)",
  ".editorial-hero-art img",
  ".mac-story-hero img",
];

/**
 * Curated full-width & editorial photography surfaces that receive subtle,
 * GPU-composited scroll-linked vertical parallax (clamped to <=10px desktop,
 * <=5px mobile) via independent CSS `translate` so layout never shifts.
 */
export const PARALLAX_MEDIA_SELECTORS: ReadonlyArray<{
  selector: string;
  maxPx: number;
  kind: "hero" | "editorial";
}> = [
  {
    selector: ".home-ref-hero[data-media-mode='image'] .home-ref-hero-image:not(video)",
    maxPx: 7,
    kind: "hero",
  },
  {
    selector: ".minimal-editorial-hero-image:not(video)",
    maxPx: 8,
    kind: "hero",
  },
  {
    selector: ".editorial-chapter-art img",
    maxPx: 10,
    kind: "editorial",
  },
  {
    selector: ".minimal-editorial-final-media img",
    maxPx: 7,
    kind: "editorial",
  },
  {
    selector: ".learn-more-extra-image img",
    maxPx: 8,
    kind: "editorial",
  },
  {
    selector: ".mac-story-hero img",
    maxPx: 8,
    kind: "hero",
  },
  {
    selector: ".mac-story-panel-media img",
    maxPx: 7,
    kind: "editorial",
  },
];

const EXCLUDED_ANCESTOR_SELECTOR = [
  "header",
  "nav",
  "form",
  ".admin-shell",
  ".admin-homepage-preview-frame",
  ".bag-drawer",
  ".bag-drawer-root",
  ".instant-search",
  ".apple-buy-swipe-gallery-wrapper",
  ".apple-buy-lightbox-overlay",
  ".home-ref-hero[data-media-mode='video']",
  ".home-ref-tile[data-media-mode='video']",
  ".home-ref-video-stage",
  ".home-ref-video-media",
  ".minimal-editorial-hero-video-wrap",
  ".minimal-editorial-film",
  "[data-motion='off']",
].join(", ");

function shouldSkipElement(el: HTMLElement): boolean {
  if (el.tagName === "VIDEO") return true;
  if (el.closest(EXCLUDED_ANCESTOR_SELECTOR)) return true;
  if (el.querySelector("video")) return true;
  return false;
}

function revealImmediately(el: HTMLElement): void {
  el.dataset.bsgRevealed = "true";
  el.classList.add("is-revealed");
  el.style.removeProperty("--bsg-reveal-delay");
}

function isCoverPhotography(el: HTMLElement): boolean {
  if (
    el.classList.contains("editorial-image-cover") ||
    el.classList.contains("is-cover") ||
    el.classList.contains("is-full-bleed")
  ) {
    return true;
  }
  if (el.closest(".home-ref-media-cover, .mac-story-panel-media.is-cover")) {
    return true;
  }
  return el.style.objectFit === "cover";
}

/**
 * Restrained, Apple-inspired progressive scroll-reveal, cinematic hero settle,
 * and subtle GPU scroll-parallax orchestrator for public Buy & Sell GH pages.
 *
 * - Zero layout shift (only animates composited `opacity`, `transform`, `translate`, `scale`)
 * - Never hides above-the-fold LCP content or touches cinematic `<video>` players
 * - Never interferes with Admin CMS inline `imageTransform` styles
 * - Respects `prefers-reduced-motion: reduce` (including live OS preference toggles)
 * - Uses IntersectionObserver + batched rAF scroll pass for silky 60fps performance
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

    const neutralizeAllMotion = () => {
      root.querySelectorAll<HTMLElement>("[data-bsg-reveal]").forEach((el) => {
        revealImmediately(el);
      });
      root.querySelectorAll<HTMLElement>("[data-bsg-parallax]").forEach((el) => {
        el.removeAttribute("data-bsg-parallax");
        el.removeAttribute("data-bsg-parallax-cover");
        el.style.removeProperty("--bsg-parallax-y");
      });
      root.querySelectorAll<HTMLElement>("[data-bsg-cinematic-hero]").forEach((el) => {
        el.removeAttribute("data-bsg-cinematic-hero");
      });
    };

    if (mediaQuery?.matches || typeof IntersectionObserver === "undefined") {
      root.setAttribute("data-motion-mode", "reduced");
      neutralizeAllMotion();
      return;
    }

    root.setAttribute("data-motion-mode", "cinema");

    const pendingReveals = new Set<HTMLElement>();
    const revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top <= window.innerHeight * 0.96) {
            const target = entry.target as HTMLElement;
            target.dataset.bsgRevealed = "true";
            target.classList.add("is-revealed");
            pendingReveals.delete(target);
            revealObserver.unobserve(target);
          }
        }
      },
      {
        rootMargin: "0px 0px -28px 0px",
        threshold: 0.04,
      }
    );

    const parallaxMeta = new Map<HTMLElement, number>();
    const activeParallax = new Set<HTMLElement>();
    let parallaxRafId: number | null = null;

    const updateParallaxFrames = () => {
      parallaxRafId = null;
      if (activeParallax.size === 0) return;

      const viewportH = window.innerHeight || 900;
      const isCompactViewport = (window.innerWidth || 1440) <= 768;
      const writes: Array<[HTMLElement, string]> = [];

      // Batch all DOM measurements before writing styles (zero layout thrash)
      activeParallax.forEach((el) => {
        if (!el.isConnected) {
          activeParallax.delete(el);
          parallaxMeta.delete(el);
          return;
        }
        const rect = el.getBoundingClientRect();
        if (rect.height <= 0 || rect.bottom < -160 || rect.top > viewportH + 160) {
          return;
        }
        const configuredMax = parallaxMeta.get(el) ?? SITE_MOTION_TOKENS.parallaxDesktopMaxPx;
        const viewportMax = isCompactViewport
          ? Math.min(configuredMax, SITE_MOTION_TOKENS.parallaxMobileMaxPx)
          : configuredMax;
        // Dynamically cap travel within 2.4% of frame height so cover overscan never exposes an edge
        const safeAmplitude = Math.min(viewportMax, Math.max(3, Math.round(rect.height * 0.024)));

        const centerRatio = (rect.top + rect.height * 0.5) / viewportH;
        const normalized = Math.max(-1, Math.min(1, (0.5 - centerRatio) * 1.45));
        const offsetPx = Math.round(normalized * safeAmplitude * 10) / 10;
        writes.push([el, `${offsetPx}px`]);
      });

      for (const [el, value] of writes) {
        el.style.setProperty("--bsg-parallax-y", value);
      }
    };

    const scheduleParallaxUpdate = () => {
      if (parallaxRafId !== null || activeParallax.size === 0) return;
      parallaxRafId = window.requestAnimationFrame(updateParallaxFrames);
    };

    const parallaxObserver = new IntersectionObserver(
      (entries) => {
        let changed = false;
        for (const entry of entries) {
          const target = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            activeParallax.add(target);
            changed = true;
          } else {
            activeParallax.delete(target);
          }
        }
        if (changed) scheduleParallaxUpdate();
      },
      {
        rootMargin: "120px 0px 120px 0px",
        threshold: 0,
      }
    );

    const registerElements = () => {
      const viewportH = window.innerHeight || 900;
      const viewportW = window.innerWidth || 1440;
      const foldThreshold = viewportH * 0.94;
      const kinds: RevealKind[] = ["heading", "editorial", "media"];

      // 1. Progressive scroll reveals
      for (const kind of kinds) {
        const selector = SITE_MOTION_SELECTORS[kind].join(", ");
        const matched = root.querySelectorAll<HTMLElement>(selector);
        const siblingIndexByParent = new WeakMap<Element, number>();

        matched.forEach((el) => {
          if (el.dataset.bsgReveal || shouldSkipElement(el)) return;
          if (el.children.length === 0 && !el.textContent?.trim() && el.tagName !== "IMG") return;
          const rect = el.getBoundingClientRect();
          // Skip collapsed elements; NEVER hide above-the-fold LCP content or horizontal carousel cards
          if (rect.height <= 0 || rect.width <= 0) return;
          if (
            rect.top <= foldThreshold ||
            rect.left >= viewportW ||
            Boolean(el.closest(".store-carousel-track"))
          ) {
            el.dataset.bsgReveal = kind;
            el.dataset.bsgRevealed = "true";
            el.classList.add("is-revealed");
            return;
          }

          el.dataset.bsgReveal = kind;

          // Harmonious copy -> media stagger inside editorial chapters & homepage heroes
          if (el.classList.contains("editorial-chapter-art")) {
            el.style.setProperty("--bsg-reveal-delay", "110ms");
          } else if (el.classList.contains("home-ref-hero-image")) {
            el.style.setProperty("--bsg-reveal-delay", "90ms");
          } else {
            const parent = el.parentElement;
            if (parent && (kind === "media" || kind === "editorial")) {
              const idx = siblingIndexByParent.get(parent) ?? 0;
              siblingIndexByParent.set(parent, idx + 1);
              const delayMs = Math.min(
                idx * SITE_MOTION_TOKENS.staggerStepMs,
                SITE_MOTION_TOKENS.maxStaggerMs
              );
              if (delayMs > 0) {
                el.style.setProperty("--bsg-reveal-delay", `${delayMs}ms`);
              }
            }
          }

          pendingReveals.add(el);
          revealObserver.observe(el);
        });
      }

      // 2. Serene one-shot slow-motion dolly-out on large non-video hero photography
      const heroSelector = CINEMATIC_HERO_SELECTORS.join(", ");
      root.querySelectorAll<HTMLElement>(heroSelector).forEach((el) => {
        if (el.dataset.bsgCinematicHero || shouldSkipElement(el)) return;
        const rect = el.getBoundingClientRect();
        if (rect.height <= 0 || rect.width <= 0) return;
        el.dataset.bsgCinematicHero = isCoverPhotography(el) ? "cover" : "studio";
      });

      // 3. Subtle GPU scroll-linked parallax on full-width & editorial photography
      for (const spec of PARALLAX_MEDIA_SELECTORS) {
        root.querySelectorAll<HTMLElement>(spec.selector).forEach((el) => {
          if (parallaxMeta.has(el) || shouldSkipElement(el)) return;
          const rect = el.getBoundingClientRect();
          if (rect.height < 120 || rect.width < 120) return;

          const cover = isCoverPhotography(el);
          el.dataset.bsgParallax = spec.kind;
          if (cover) {
            el.dataset.bsgParallaxCover = "true";
          }
          parallaxMeta.set(el, cover ? spec.maxPx : Math.min(spec.maxPx, 7));
          parallaxObserver.observe(el);
        });
      }

      scheduleParallaxUpdate();
    };

    const flushVisibleOnScroll = () => {
      if (pendingReveals.size > 0) {
        const thresholdY = (window.innerHeight || 900) * 0.98;
        pendingReveals.forEach((el) => {
          const rect = el.getBoundingClientRect();
          if ((rect.height <= 0 && rect.width <= 0) || rect.top <= thresholdY || rect.bottom <= 0) {
            el.dataset.bsgRevealed = "true";
            el.classList.add("is-revealed");
            pendingReveals.delete(el);
            revealObserver.unobserve(el);
          }
        });
      }
      scheduleParallaxUpdate();
    };

    const initialRafId = window.requestAnimationFrame(() => {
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
        pendingReveals.clear();
        activeParallax.clear();
        parallaxMeta.clear();
        revealObserver.disconnect();
        parallaxObserver.disconnect();
        if (parallaxRafId !== null) {
          window.cancelAnimationFrame(parallaxRafId);
          parallaxRafId = null;
        }
        neutralizeAllMotion();
      }
    };

    window.addEventListener("scroll", flushVisibleOnScroll, { passive: true });
    window.addEventListener("resize", flushVisibleOnScroll, { passive: true });
    mediaQuery?.addEventListener?.("change", onReducedMotionChange);

    return () => {
      window.cancelAnimationFrame(initialRafId);
      if (parallaxRafId !== null) window.cancelAnimationFrame(parallaxRafId);
      window.clearTimeout(hydrateTimer1);
      window.clearTimeout(hydrateTimer2);
      window.removeEventListener("scroll", flushVisibleOnScroll);
      window.removeEventListener("resize", flushVisibleOnScroll);
      mediaQuery?.removeEventListener?.("change", onReducedMotionChange);
      revealObserver.disconnect();
      parallaxObserver.disconnect();
      pendingReveals.clear();
      activeParallax.clear();
      parallaxMeta.forEach((_amp, el) => {
        el.style.removeProperty("--bsg-parallax-y");
      });
      parallaxMeta.clear();
    };
  }, [scopeRef, pathname]);
}
