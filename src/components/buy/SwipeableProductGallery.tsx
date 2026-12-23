import React, { useState, useRef, useEffect, useCallback } from "react";
import { ChevronLeft, ChevronRight, ImageOff, Maximize2, Pause, Play, X } from "lucide-react";
import type { ImagePresentationConfig } from "../../cms/types";
import {
  resolveEffectiveImageUrl,
  resolveImageFrameStyle,
  resolveImagePresentationStyle,
  useIsMobileViewport,
} from "../../cms/imagePresentation";
import { useResolvedMediaUrl } from "../../cms/localMediaStore";
import { useUnifiedStudioImageUrl } from "../../cms/unifiedProductCutout";

export interface SwipeableGalleryImage {
  src: string;
  alt: string;
  caption?: string;
  imagePresentation?: ImagePresentationConfig;
}

export interface SwipeableProductGalleryProps {
  images: SwipeableGalleryImage[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  productName: string;
  darkStage?: boolean;
  className?: string;
  showCounter?: boolean;
  showThumbnails?: boolean;
  showDots?: boolean;
  enableZoom?: boolean;
  /** Admin-controlled autoplay for editorial galleries ONLY. Never changes selected colour. */
  autoPlay?: boolean;
  autoPlayIntervalMs?: number;
  activeColorKey?: string;
  activeColorLabel?: string;
}

function ResolvedGalleryImg({
  src,
  alt,
  imagePresentation,
  sectionBackground = "#ffffff",
  isMobile = false,
  className,
  style,
  dataTestId,
  loading,
  fetchPriority,
  onClick,
  ariaHidden,
}: {
  src: string;
  alt: string;
  imagePresentation?: ImagePresentationConfig;
  sectionBackground?: string;
  isMobile?: boolean;
  className?: string;
  style?: React.CSSProperties;
  dataTestId?: string;
  loading?: "eager" | "lazy";
  fetchPriority?: "high" | "low" | "auto";
  onClick?: () => void;
  ariaHidden?: boolean;
}) {
  const effectiveRaw = resolveEffectiveImageUrl(src, imagePresentation);
  const { resolvedUrl } = useResolvedMediaUrl(effectiveRaw);
  const baseSrc = resolvedUrl || effectiveRaw;
  const { src: finalSrc, isUnifiedCutout } = useUnifiedStudioImageUrl(baseSrc, imagePresentation, {
    sectionBackground,
    fit: "contain",
    isMobile,
  });

  return (
    <img
      src={finalSrc}
      alt={alt}
      aria-hidden={ariaHidden}
      className={className}
      style={style}
      data-testid={dataTestId}
      data-unified-cutout={isUnifiedCutout ? "true" : undefined}
      loading={loading}
      fetchPriority={fetchPriority}
      decoding="async"
      draggable={false}
      onClick={onClick}
    />
  );
}

export function SwipeableProductGallery({
  images,
  activeIndex,
  onSelectIndex,
  productName,
  darkStage = false,
  className = "",
  showCounter = true,
  showThumbnails = false,
  showDots = true,
  enableZoom = true,
  autoPlay = false,
  autoPlayIntervalMs = 4500,
  activeColorKey,
  activeColorLabel,
}: SwipeableProductGalleryProps) {
  const isMobileViewport = useIsMobileViewport();
  const containerRef = useRef<HTMLDivElement>(null);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [autoPlayPausedByUser, setAutoPlayPausedByUser] = useState(false);
  const [isHoveringOrFocused, setIsHoveringOrFocused] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const directionLockedRef = useRef<"horizontal" | "vertical" | null>(null);
  const mouseStartRef = useRef<{ x: number; isDown: boolean } | null>(null);
  const didDragRef = useRef(false);
  const wheelLockUntilRef = useRef(0);
  const prevColorKeyRef = useRef<string | undefined>(activeColorKey);
  const dotButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

  // Safe active index boundary clamp
  const total = images.length;
  const safeIndex = total > 0 ? Math.min(Math.max(0, activeIndex), total - 1) : 0;

  // Always reset to first image of the newly selected colour when colour variant changes
  useEffect(() => {
    if (prevColorKeyRef.current !== activeColorKey) {
      prevColorKeyRef.current = activeColorKey;
      if (activeIndex !== 0) {
        onSelectIndex(0);
      }
    }
  }, [activeColorKey, activeIndex, onSelectIndex]);

  // Keep parent active index clamped if switching to a colour with fewer images
  useEffect(() => {
    if (total > 0 && activeIndex >= total) {
      onSelectIndex(0);
    }
  }, [total, activeIndex, onSelectIndex]);

  // Reset manual autoplay pause if admin toggles autoplay off/on
  useEffect(() => {
    if (!autoPlay) {
      setAutoPlayPausedByUser(false);
    }
  }, [autoPlay]);

  // Admin-controlled editorial autoplay: advances ONLY within the active colour's gallery
  useEffect(() => {
    if (!autoPlay || autoPlayPausedByUser || isHoveringOrFocused || isDragging || zoomOpen || total <= 1) {
      return;
    }
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const intervalMs = Math.min(15000, Math.max(2000, autoPlayIntervalMs || 4500));
    const timer = window.setInterval(() => {
      onSelectIndex((safeIndex + 1) % total);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [
    autoPlay,
    autoPlayPausedByUser,
    autoPlayIntervalMs,
    isHoveringOrFocused,
    isDragging,
    zoomOpen,
    safeIndex,
    total,
    onSelectIndex,
  ]);

  // Close zoom lightbox on Escape and support Left/Right arrow navigation while zoomed
  useEffect(() => {
    if (!zoomOpen) return;
    const handleLightboxKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setZoomOpen(false);
      } else if (e.key === "ArrowLeft" && safeIndex > 0) {
        e.preventDefault();
        onSelectIndex(safeIndex - 1);
      } else if (e.key === "ArrowRight" && safeIndex < total - 1) {
        e.preventDefault();
        onSelectIndex(safeIndex + 1);
      }
    };
    window.addEventListener("keydown", handleLightboxKey);
    return () => window.removeEventListener("keydown", handleLightboxKey);
  }, [zoomOpen, safeIndex, total, onSelectIndex]);

  // Touch event handlers for mobile devices
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (total <= 1) return;
    const touch = e.touches[0];
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now(),
    };
    directionLockedRef.current = null;
    didDragRef.current = false;
    setIsDragging(true);
    setDragOffset(0);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current || total <= 1) return;
    const touch = e.touches[0];
    const deltaX = touch.clientX - touchStartRef.current.x;
    const deltaY = touch.clientY - touchStartRef.current.y;

    if (!directionLockedRef.current) {
      if (Math.abs(deltaY) > 8 && Math.abs(deltaY) >= Math.abs(deltaX)) {
        directionLockedRef.current = "vertical";
        setIsDragging(false);
        setDragOffset(0);
        return;
      }
      if (Math.abs(deltaX) > 8 && Math.abs(deltaX) > Math.abs(deltaY)) {
        directionLockedRef.current = "horizontal";
        didDragRef.current = true;
      }
    }

    if (directionLockedRef.current === "horizontal") {
      if (e.cancelable) {
        e.preventDefault();
      }
      let resistanceDelta = deltaX;
      if ((safeIndex === 0 && deltaX > 0) || (safeIndex === total - 1 && deltaX < 0)) {
        resistanceDelta = deltaX * 0.32;
      }
      setDragOffset(resistanceDelta);
    }
  };

  const handleTouchEnd = () => {
    if (!touchStartRef.current) return;
    const isHorizontal = directionLockedRef.current === "horizontal";
    const offset = dragOffset;

    touchStartRef.current = null;
    directionLockedRef.current = null;
    setIsDragging(false);
    setDragOffset(0);

    if (isHorizontal) {
      const SWIPE_THRESHOLD = 40;
      if (offset < -SWIPE_THRESHOLD && safeIndex < total - 1) {
        onSelectIndex(safeIndex + 1);
      } else if (offset > SWIPE_THRESHOLD && safeIndex > 0) {
        onSelectIndex(safeIndex - 1);
      }
    }
  };

  // Trackpad two-finger horizontal swipe support (debounced so one swipe moves one image cleanly)
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (total <= 1) return;
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 24) {
      return;
    }
    const now = Date.now();
    if (now < wheelLockUntilRef.current) {
      return;
    }
    if (e.deltaX > 24 && safeIndex < total - 1) {
      wheelLockUntilRef.current = now + 380;
      onSelectIndex(safeIndex + 1);
    } else if (e.deltaX < -24 && safeIndex > 0) {
      wheelLockUntilRef.current = now + 380;
      onSelectIndex(safeIndex - 1);
    }
  };

  // Mouse drag event handlers for desktop with window-level listeners
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (total <= 1) return;
    if (e.button !== 0) return;
    mouseStartRef.current = { x: e.clientX, isDown: true };
    didDragRef.current = false;
    setIsDragging(true);
    setDragOffset(0);
  };

  useEffect(() => {
    const handleWindowMouseMove = (e: MouseEvent) => {
      if (!mouseStartRef.current?.isDown || total <= 1) return;
      const deltaX = e.clientX - mouseStartRef.current.x;
      if (Math.abs(deltaX) > 6) {
        didDragRef.current = true;
      }
      let resistanceDelta = deltaX;
      if ((safeIndex === 0 && deltaX > 0) || (safeIndex === total - 1 && deltaX < 0)) {
        resistanceDelta = deltaX * 0.32;
      }
      setDragOffset(resistanceDelta);
    };

    const handleWindowMouseUp = (e: MouseEvent) => {
      if (!mouseStartRef.current?.isDown) return;
      const deltaX = e.clientX - mouseStartRef.current.x;
      mouseStartRef.current = null;
      setIsDragging(false);
      setDragOffset(0);

      const DRAG_THRESHOLD = 45;
      if (deltaX < -DRAG_THRESHOLD && safeIndex < total - 1) {
        onSelectIndex(safeIndex + 1);
      } else if (deltaX > DRAG_THRESHOLD && safeIndex > 0) {
        onSelectIndex(safeIndex - 1);
      }
    };

    if (isDragging) {
      window.addEventListener("mousemove", handleWindowMouseMove);
      window.addEventListener("mouseup", handleWindowMouseUp);
    }
    return () => {
      window.removeEventListener("mousemove", handleWindowMouseMove);
      window.removeEventListener("mouseup", handleWindowMouseUp);
    };
  }, [isDragging, safeIndex, total, onSelectIndex]);

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (total <= 1) return;
      if (e.key === "ArrowLeft" && safeIndex > 0) {
        e.preventDefault();
        onSelectIndex(safeIndex - 1);
      } else if (e.key === "ArrowRight" && safeIndex < total - 1) {
        e.preventDefault();
        onSelectIndex(safeIndex + 1);
      } else if (e.key === "Home") {
        e.preventDefault();
        onSelectIndex(0);
      } else if (e.key === "End") {
        e.preventDefault();
        onSelectIndex(total - 1);
      }
    },
    [safeIndex, total, onSelectIndex]
  );

  const prevImage = () => {
    if (safeIndex > 0) {
      onSelectIndex(safeIndex - 1);
    }
  };

  const nextImage = () => {
    if (safeIndex < total - 1) {
      onSelectIndex(safeIndex + 1);
    }
  };

  if (!images || images.length === 0) {
    const emptyLabel = activeColorLabel
      ? `No dedicated photos assigned for ${productName} in ${activeColorLabel} yet`
      : `${productName} image unavailable`;
    return (
      <div
        className={`apple-buy-stage ${darkStage ? "apple-buy-stage-dark" : ""} ${className}`}
        data-testid="gallery-image-unavailable"
        data-active-color-key={activeColorKey}
        data-active-color={activeColorLabel}
        data-image-count={0}
      >
        <div
          className="apple-buy-stage-placeholder"
          role="img"
          aria-label={emptyLabel}
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            padding: "32px 24px",
            textAlign: "center",
            maxWidth: 340,
            margin: "0 auto",
          }}
        >
          <ImageOff size={36} strokeWidth={1.5} aria-hidden="true" style={{ opacity: 0.55 }} />
          <span style={{ fontWeight: 700, fontSize: 15, color: darkStage ? "#f5f5f7" : "#1d1d1f" }}>
            {activeColorLabel ? `Photos unavailable for ${activeColorLabel}` : "Product image unavailable"}
          </span>
          <span style={{ fontSize: 12.5, lineHeight: 1.5, color: darkStage ? "#a1a1a6" : "#6e6e73" }}>
            {activeColorLabel
              ? `No dedicated gallery photos are assigned to ${activeColorLabel} yet. Other colour photos are not substituted.`
              : "No verified gallery photos are assigned to this listing yet."}
          </span>
        </div>
      </div>
    );
  }

  const currentImage = images[safeIndex] ?? images[0];

  return (
    <div
      className={`apple-buy-swipe-gallery-wrapper ${className}`}
      data-testid="product-color-gallery"
      data-active-color-key={activeColorKey}
      data-active-color={activeColorLabel}
      data-image-count={total}
      data-active-index={safeIndex}
      onMouseEnter={() => setIsHoveringOrFocused(true)}
      onMouseLeave={() => setIsHoveringOrFocused(false)}
      onFocus={() => setIsHoveringOrFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsHoveringOrFocused(false);
        }
      }}
    >
      {/* Viewport Stage: Single large image visible at a time with arrows, counter, zoom & mouse/trackpad/touch swipe */}
      <div
        ref={containerRef}
        className={`apple-buy-stage apple-buy-swipe-stage ${darkStage ? "apple-buy-stage-dark" : ""} ${
          isDragging ? "is-dragging" : ""
        }`}
        tabIndex={0}
        role="region"
        aria-roledescription="carousel"
        aria-label={`${productName}${activeColorLabel ? ` in ${activeColorLabel}` : ""} gallery, showing image ${safeIndex + 1} of ${total}`}
        onKeyDown={handleKeyDown}
        onWheel={handleWheel}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onMouseDown={handleMouseDown}
      >
        {/* Slides Track: Keyed by activeColorKey for smooth Apple-style cross-fade when switching colour */}
        <div
          key={activeColorKey || "default"}
          className="apple-buy-swipe-track apple-buy-color-fade"
          style={{
            transform: `translateX(calc(-${safeIndex * 100}% + ${dragOffset}px))`,
            transition:
              isDragging || prefersReducedMotion
                ? "none"
                : "transform 0.56s cubic-bezier(0.16, 1, 0.3, 1)",
          }}
        >
          {images.map((img, idx) => {
            const stageBg = darkStage ? "#111113" : "#ffffff";
            const isActiveSlide = idx === safeIndex;
            return (
              <div
                key={`${img.src}-${idx}`}
                className={`apple-buy-swipe-slide ${isActiveSlide ? "is-active-slide" : "is-inactive-slide"}`}
                aria-hidden={!isActiveSlide}
                style={resolveImageFrameStyle(img.imagePresentation, {
                  isMobile: isMobileViewport,
                  clearContainerTintOnInherit: true,
                })}
              >
                <ResolvedGalleryImg
                  src={img.src}
                  alt={img.alt || `${productName}${activeColorLabel ? ` in ${activeColorLabel}` : ""} angle ${idx + 1}`}
                  imagePresentation={img.imagePresentation}
                  sectionBackground={stageBg}
                  isMobile={isMobileViewport}
                  className="apple-buy-stage-img"
                  style={resolveImagePresentationStyle(img.imagePresentation, {
                    isMobile: isMobileViewport,
                    defaultFit: "contain",
                    sectionBackground: stageBg,
                  })}
                  dataTestId={idx === safeIndex ? "gallery-main-image" : undefined}
                  loading="eager"
                  fetchPriority={idx === 0 ? "high" : "auto"}
                  onClick={() => {
                    if (enableZoom && !didDragRef.current) {
                      setZoomOpen(true);
                    }
                  }}
                />
              </div>
            );
          })}
        </div>

        {/* Optional Editorial Autoplay Pause / Play Control */}
        {autoPlay && total > 1 && (
          <button
            type="button"
            className="apple-buy-autoplay-btn"
            data-testid="gallery-autoplay-toggle"
            onClick={(e) => {
              e.stopPropagation();
              setAutoPlayPausedByUser((prev) => !prev);
            }}
            aria-label={autoPlayPausedByUser ? "Resume gallery autoplay" : "Pause gallery autoplay"}
            title={autoPlayPausedByUser ? "Resume autoplay" : "Pause autoplay"}
          >
            {autoPlayPausedByUser ? <Play size={13} fill="currentColor" /> : <Pause size={13} fill="currentColor" />}
          </button>
        )}

        {/* Zoom / Expand Control */}
        {enableZoom && (
          <button
            type="button"
            className="apple-buy-zoom-btn"
            data-testid="gallery-zoom-btn"
            onClick={(e) => {
              e.stopPropagation();
              setZoomOpen(true);
            }}
            aria-label={`Zoom ${productName} image`}
            title="Inspect full image"
          >
            <Maximize2 size={15} strokeWidth={2} />
          </button>
        )}

        {/* Previous Navigation Arrow */}
        {total > 1 && (
          <button
            type="button"
            data-testid="gallery-prev-btn"
            className={`apple-buy-nav-btn apple-buy-nav-btn-prev ${safeIndex === 0 ? "is-disabled" : ""}`}
            onClick={(e) => {
              e.stopPropagation();
              prevImage();
            }}
            disabled={safeIndex === 0}
            aria-label="Previous product image"
            title="Previous image (Left arrow)"
          >
            <ChevronLeft size={20} strokeWidth={2.2} />
          </button>
        )}

        {/* Next Navigation Arrow */}
        {total > 1 && (
          <button
            type="button"
            data-testid="gallery-next-btn"
            className={`apple-buy-nav-btn apple-buy-nav-btn-next ${safeIndex === total - 1 ? "is-disabled" : ""}`}
            onClick={(e) => {
              e.stopPropagation();
              nextImage();
            }}
            disabled={safeIndex === total - 1}
            aria-label="Next product image"
            title="Next image (Right arrow)"
          >
            <ChevronRight size={20} strokeWidth={2.2} />
          </button>
        )}

        {/* Image Counter Badge (e.g. 1 / 3) */}
        {total > 1 && showCounter && (
          <div className="apple-buy-counter-badge" data-testid="gallery-counter" aria-live="polite">
            {safeIndex + 1} / {total}
          </div>
        )}
      </div>

      {/* Optional subtle active slide caption */}
      {currentImage?.caption && (
        <p className="apple-buy-slide-caption" data-testid="gallery-slide-caption">
          {currentImage.caption}
        </p>
      )}

      {/* Aligned Clickable Thumbnails (strictly colour-scoped — never switches selected colour) */}
      {showThumbnails && total > 1 && (
        <div
          className="apple-buy-thumbnails"
          role="group"
          aria-label={`${productName}${activeColorLabel ? ` (${activeColorLabel})` : ""} thumbnails`}
          data-testid="gallery-thumbnails"
        >
          {images.map((img, idx) => {
            const isActive = idx === safeIndex;
            return (
              <button
                key={`${activeColorKey || "c"}-${img.src}-${idx}-thumb`}
                type="button"
                data-testid={`gallery-thumb-${idx}`}
                aria-pressed={isActive}
                aria-label={`Show image ${idx + 1} of ${total}: ${img.caption || img.alt || productName}`}
                className={`apple-buy-thumb ${isActive ? "is-selected" : ""}`}
                onClick={() => onSelectIndex(idx)}
              >
                <ResolvedGalleryImg
                  src={img.src}
                  alt=""
                  ariaHidden
                  imagePresentation={img.imagePresentation}
                  loading="eager"
                />
              </button>
            );
          })}
        </div>
      )}

      {/* Pagination Dots (one accessible gold/neutral dot per actual gallery image) */}
      {showDots && total > 1 && (
        <div
          className={`apple-buy-pagination-dots ${darkStage ? "is-dark-stage" : ""}`}
          role="tablist"
          data-testid="gallery-pagination-dots"
          aria-label={`${productName}${activeColorLabel ? ` (${activeColorLabel})` : ""} image pagination`}
        >
          {images.map((img, idx) => {
            const isActive = idx === safeIndex;
            const handleDotKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
              let nextIdx: number | null = null;
              if (e.key === "ArrowRight") nextIdx = Math.min(total - 1, idx + 1);
              else if (e.key === "ArrowLeft") nextIdx = Math.max(0, idx - 1);
              else if (e.key === "Home") nextIdx = 0;
              else if (e.key === "End") nextIdx = total - 1;
              if (nextIdx !== null && nextIdx !== idx) {
                e.preventDefault();
                onSelectIndex(nextIdx);
                dotButtonRefs.current[nextIdx]?.focus();
              }
            };
            return (
              <button
                key={`${activeColorKey || "c"}-${img.src}-${idx}-dot`}
                ref={(el) => {
                  dotButtonRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                data-testid={`gallery-dot-${idx}`}
                aria-selected={isActive}
                tabIndex={isActive ? 0 : -1}
                className={`apple-buy-dot ${isActive ? "is-active" : ""}`}
                onClick={() => onSelectIndex(idx)}
                onKeyDown={handleDotKeyDown}
                aria-label={`Show ${productName}${activeColorLabel ? ` in ${activeColorLabel}` : ""} image ${idx + 1} of ${total}${img.caption ? `: ${img.caption}` : ""}`}
                title={img.caption ? `${img.caption} (${idx + 1} / ${total})` : `Image ${idx + 1} of ${total}`}
              >
                <span className="apple-buy-dot-inner" />
              </button>
            );
          })}
        </div>
      )}

      {/* Full-Resolution Zoom Lightbox Modal */}
      {enableZoom && zoomOpen && currentImage && (
        <div
          className="apple-buy-lightbox-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`${productName}${activeColorLabel ? ` in ${activeColorLabel}` : ""} zoomed view`}
          data-testid="gallery-zoom-modal"
          onClick={() => setZoomOpen(false)}
        >
          <div className="apple-buy-lightbox-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="apple-buy-lightbox-header">
              <span className="apple-buy-lightbox-caption">
                {productName}
                {activeColorLabel ? ` — ${activeColorLabel}` : ""}
                {currentImage.caption ? ` · ${currentImage.caption}` : ""}
                {total > 1 ? ` (${safeIndex + 1} / ${total})` : ""}
              </span>
              <button
                type="button"
                className="apple-buy-lightbox-close"
                data-testid="gallery-zoom-close"
                onClick={() => setZoomOpen(false)}
                aria-label="Close zoomed image"
              >
                <X size={20} />
              </button>
            </div>
            <div className="apple-buy-lightbox-stage">
              {total > 1 && (
                <button
                  type="button"
                  className={`apple-buy-nav-btn apple-buy-nav-btn-prev ${safeIndex === 0 ? "is-disabled" : ""}`}
                  onClick={prevImage}
                  disabled={safeIndex === 0}
                  aria-label="Previous image"
                >
                  <ChevronLeft size={20} strokeWidth={2.2} />
                </button>
              )}
              <ResolvedGalleryImg
                src={currentImage.src}
                alt={currentImage.alt || productName}
                imagePresentation={currentImage.imagePresentation}
                className="apple-buy-lightbox-img"
              />
              {total > 1 && (
                <button
                  type="button"
                  className={`apple-buy-nav-btn apple-buy-nav-btn-next ${safeIndex === total - 1 ? "is-disabled" : ""}`}
                  onClick={nextImage}
                  disabled={safeIndex === total - 1}
                  aria-label="Next image"
                >
                  <ChevronRight size={20} strokeWidth={2.2} />
                </button>
              )}
            </div>
            {showDots && !showThumbnails && total > 1 && (
              <div
                className="apple-buy-pagination-dots apple-buy-lightbox-dots"
                role="tablist"
                aria-label={`${productName} zoomed image pagination`}
              >
                {images.map((img, idx) => {
                  const isActive = idx === safeIndex;
                  return (
                    <button
                      key={`zoom-dot-${img.src}-${idx}`}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`apple-buy-dot ${isActive ? "is-active" : ""}`}
                      onClick={() => onSelectIndex(idx)}
                      aria-label={`Show zoomed image ${idx + 1} of ${total}`}
                    >
                      <span className="apple-buy-dot-inner" />
                    </button>
                  );
                })}
              </div>
            )}
            {showThumbnails && total > 1 && (
              <div className="apple-buy-thumbnails apple-buy-lightbox-thumbs">
                {images.map((img, idx) => (
                  <button
                    key={`zoom-${img.src}-${idx}`}
                    type="button"
                    className={`apple-buy-thumb ${idx === safeIndex ? "is-selected" : ""}`}
                    onClick={() => onSelectIndex(idx)}
                    aria-label={`View zoomed image ${idx + 1}`}
                  >
                    <ResolvedGalleryImg
                      src={img.src}
                      alt=""
                      ariaHidden
                      imagePresentation={img.imagePresentation}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
