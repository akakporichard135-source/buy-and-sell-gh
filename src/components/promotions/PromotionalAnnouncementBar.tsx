import { ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../../context/CartContext";
import {
  getActiveAnnouncementCampaigns,
  type AnnouncementBannerItem,
} from "../../promotions/announcementCampaigns";

export function PromotionalAnnouncementBar() {
  const { promotions, refreshPromotions } = useCart();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [clockTick, setClockTick] = useState(() => Date.now());
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Revalidate fresh promotions from Supabase on mount so removed/unpublished
  // campaigns never linger from stale client state.
  useEffect(() => {
    void refreshPromotions();
  }, [refreshPromotions]);

  // Periodically re-evaluate campaign flight windows when any promotion has a start or end date,
  // so expired banners vanish automatically without requiring a manual page reload.
  const hasDatedCampaigns = useMemo(
    () => promotions.some((p) => Boolean(p.startDate || p.endDate)),
    [promotions]
  );

  useEffect(() => {
    if (!hasDatedCampaigns) return;
    const interval = window.setInterval(() => {
      setClockTick(Date.now());
    }, 30000);
    return () => window.clearInterval(interval);
  }, [hasDatedCampaigns]);

  // Extract ONLY active, published, date-eligible campaigns configured for the announcement bar.
  // Never injects hardcoded fallback messages when no active campaign exists.
  const announcements: AnnouncementBannerItem[] = useMemo(() => {
    return getActiveAnnouncementCampaigns(promotions, new Date(clockTick));
  }, [promotions, clockTick]);

  // Keep index safely within bounds when campaigns are added, removed, or expire
  useEffect(() => {
    if (announcements.length === 0) {
      setCurrentIndex(0);
    } else if (currentIndex >= announcements.length) {
      setCurrentIndex(0);
    }
  }, [announcements.length, currentIndex]);

  // Handle automatic rotation only when multiple active campaigns exist
  useEffect(() => {
    if (announcements.length <= 1 || isPaused) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const intervalMs = prefersReducedMotion ? 12000 : 6000;

    timerRef.current = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % announcements.length);
    }, intervalMs);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [announcements.length, isPaused]);

  // Completely hide the campaign banner (zero DOM node, zero blank space) when no active campaign exists
  if (announcements.length === 0) return null;

  const activeIndex = currentIndex % announcements.length;
  const current = announcements[activeIndex];
  const isExternal = /^https?:\/\//i.test(current.destination);

  return (
    <aside
      className="promo-announcement-bar"
      data-testid="promotions-announcement-bar"
      aria-label="Promotional announcements"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      style={{
        background: "#f5f5f7",
        borderBottom: "1px solid #e5e5ea",
        fontSize: "0.86rem",
        lineHeight: 1.4,
        padding: "8px 16px",
        textAlign: "center",
        color: "#1d1d1f",
        position: "relative",
        zIndex: 20,
        overflowWrap: "break-word",
        wordBreak: "normal",
      }}
    >
      <div
        className="promo-announcement-content"
        style={{
          maxWidth: 1080,
          margin: "0 auto",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <span style={{ fontWeight: 400, color: "#1d1d1f" }}>
          {current.text}
        </span>

        {isExternal ? (
          <a
            href={current.destination}
            target="_blank"
            rel="noopener noreferrer"
            className="promo-announcement-link"
            style={{
              color: "#0071e3",
              fontWeight: 500,
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: 2,
              whiteSpace: "nowrap",
            }}
          >
            <span>{current.ctaLabel}</span>
            <ChevronRight size={13} aria-hidden="true" />
          </a>
        ) : (
          <Link
            to={current.destination}
            className="promo-announcement-link"
            style={{
              color: "#0071e3",
              fontWeight: 500,
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: 2,
              whiteSpace: "nowrap",
            }}
          >
            <span>{current.ctaLabel}</span>
            <ChevronRight size={13} aria-hidden="true" />
          </Link>
        )}

        {announcements.length > 1 && (
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              marginLeft: 8,
            }}
          >
            {announcements.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                aria-label={`Go to announcement ${idx + 1}`}
                onClick={() => setCurrentIndex(idx)}
                style={{
                  width: idx === activeIndex ? 14 : 5,
                  height: 5,
                  borderRadius: 999,
                  background: idx === activeIndex ? "#d4af37" : "#d2d2d7",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  transition: "all 0.25s ease",
                }}
              />
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
