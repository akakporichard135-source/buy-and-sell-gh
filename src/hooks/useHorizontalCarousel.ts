import { useCallback, useEffect, useRef, useState } from "react";

export interface UseHorizontalCarouselOptions {
  /** Selector for measuring a single card's width when clicking Prev/Next */
  itemSelector?: string;
  /** Multiplier of clientWidth to scroll if no itemSelector matches */
  fallbackStepRatio?: number;
  /** Number of items (re-measures overflow when count changes) */
  itemCount?: number;
}

export function useHorizontalCarousel<T extends HTMLElement = HTMLDivElement>(
  options: UseHorizontalCarouselOptions = {}
) {
  const { itemSelector, fallbackStepRatio = 0.78, itemCount } = options;
  const trackRef = useRef<T | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const dragStateRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startScrollLeft: 0,
  });

  const updateScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const overflow = maxScroll > 6;
    setHasOverflow(overflow);
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(overflow && el.scrollLeft < maxScroll - 4);
    setScrollProgress(overflow ? Math.min(1, Math.max(0, el.scrollLeft / maxScroll)) : 0);
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    updateScrollState();

    const onScroll = () => updateScrollState();
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", updateScrollState);

    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => updateScrollState());
      ro.observe(el);
      if (el.firstElementChild) {
        ro.observe(el.firstElementChild);
      }
    }

    const timer = window.setTimeout(updateScrollState, 180);

    return () => {
      window.clearTimeout(timer);
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", updateScrollState);
      ro?.disconnect();
    };
  }, [updateScrollState, itemCount]);

  const scrollByDirection = useCallback(
    (direction: -1 | 1) => {
      const el = trackRef.current;
      if (!el) return;

      let step = Math.round(el.clientWidth * fallbackStepRatio);
      if (itemSelector) {
        const card = el.querySelector<HTMLElement>(itemSelector);
        if (card) {
          const style = window.getComputedStyle(el);
          const gap = Number.parseFloat(style.columnGap || style.gap) || 16;
          const cardWidth = card.getBoundingClientRect().width + gap;
          if (cardWidth > 40) {
            const visibleCards = Math.max(1, Math.floor(el.clientWidth / cardWidth));
            step = Math.round(cardWidth * Math.max(1, visibleCards >= 3 ? 2 : 1));
          }
        }
      }

      const prefersReduced =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      el.scrollBy({
        left: direction * Math.max(220, step),
        behavior: prefersReduced ? "auto" : "smooth",
      });

      window.setTimeout(updateScrollState, 360);
    },
    [fallbackStepRatio, itemSelector, updateScrollState]
  );

  const onMouseDown = useCallback((e: React.MouseEvent<T>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, input, select, textarea")) return;
    const el = trackRef.current;
    if (!el || el.scrollWidth <= el.clientWidth + 4) return;

    dragStateRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
    };

    const onMouseMove = (moveEvent: MouseEvent) => {
      const state = dragStateRef.current;
      if (!state.active || !trackRef.current) return;
      const dx = moveEvent.clientX - state.startX;
      if (Math.abs(dx) > 6) {
        state.moved = true;
        setIsDragging(true);
        trackRef.current.scrollLeft = state.startScrollLeft - dx;
      }
    };

    const onMouseUp = () => {
      const wasMoved = dragStateRef.current.moved;
      dragStateRef.current.active = false;
      setIsDragging(false);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      if (wasMoved) {
        const suppressClick = (clickEvent: MouseEvent) => {
          clickEvent.preventDefault();
          clickEvent.stopPropagation();
        };
        window.addEventListener("click", suppressClick, { capture: true, once: true });
        window.setTimeout(() => {
          window.removeEventListener("click", suppressClick, { capture: true });
        }, 80);
      }
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  }, []);

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<T>) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        scrollByDirection(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        scrollByDirection(-1);
      }
    },
    [scrollByDirection]
  );

  return {
    trackRef,
    canScrollLeft,
    canScrollRight,
    hasOverflow,
    scrollProgress,
    isDragging,
    scrollPrev: () => scrollByDirection(-1),
    scrollNext: () => scrollByDirection(1),
    scrollByDirection,
    updateScrollState,
    trackHandlers: {
      onMouseDown,
      onKeyDown,
    },
  };
}

/**
 * Imperatively attaches desktop mouse drag-to-scroll (6px click-safe threshold),
 * keyboard ArrowLeft/ArrowRight navigation, and ResizeObserver state sync
 * to any existing horizontal scroll track without restructuring JSX.
 */
export function attachDragAndResizeScroll(
  el: HTMLElement | null,
  onSync?: () => void
): () => void {
  if (!el) return () => {};

  let active = false;
  let moved = false;
  let startX = 0;
  let startScrollLeft = 0;

  const prevCursor = el.style.cursor;
  const refreshCursor = () => {
    const overflow = el.scrollWidth > el.clientWidth + 6;
    el.style.cursor = overflow ? "grab" : prevCursor;
    onSync?.();
  };

  const onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, input, select, textarea")) return;
    if (el.scrollWidth <= el.clientWidth + 6) return;

    active = true;
    moved = false;
    startX = e.clientX;
    startScrollLeft = el.scrollLeft;

    const onMouseMove = (moveEvent: MouseEvent) => {
      if (!active) return;
      const dx = moveEvent.clientX - startX;
      if (Math.abs(dx) > 6) {
        moved = true;
        el.style.cursor = "grabbing";
        el.classList.add("is-carousel-dragging");
        el.scrollLeft = startScrollLeft - dx;
      }
    };

    const onMouseUp = () => {
      const wasMoved = moved;
      active = false;
      el.classList.remove("is-carousel-dragging");
      refreshCursor();
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      if (wasMoved) {
        const suppressClick = (clickEvent: MouseEvent) => {
          clickEvent.preventDefault();
          clickEvent.stopPropagation();
        };
        window.addEventListener("click", suppressClick, { capture: true, once: true });
        window.setTimeout(() => {
          window.removeEventListener("click", suppressClick, { capture: true });
        }, 80);
      }
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      e.preventDefault();
      const step = Math.max(260, Math.round(el.clientWidth * 0.72));
      el.scrollBy({
        left: e.key === "ArrowRight" ? step : -step,
        behavior: "smooth",
      });
    }
  };

  refreshCursor();
  el.addEventListener("mousedown", onMouseDown);
  el.addEventListener("keydown", onKeyDown);

  let ro: ResizeObserver | undefined;
  if (typeof ResizeObserver !== "undefined") {
    ro = new ResizeObserver(refreshCursor);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
  }

  return () => {
    el.removeEventListener("mousedown", onMouseDown);
    el.removeEventListener("keydown", onKeyDown);
    el.classList.remove("is-carousel-dragging");
    el.style.cursor = prevCursor;
    ro?.disconnect();
  };
}
