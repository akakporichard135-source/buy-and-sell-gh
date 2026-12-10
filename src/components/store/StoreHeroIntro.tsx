import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useCms } from "../../cms/CmsContext";
import { defaultMainStoreConfig } from "../../cms/defaultCmsData";
import type { MainStoreConfig, StorePageSection } from "../../cms/types";
import { intentWhatsAppUrl } from "../../utils/whatsapp";
import { resolveBuiltInSectionBgStyle } from "./storeSectionStyle";
import {
  resolveEffectiveImageUrl,
  resolveImageFrameStyle,
  resolveImagePresentationStyle,
  useIsMobileViewport,
} from "../../cms/imagePresentation";

export function StoreHeroIntro({
  section,
  configOverride,
}: {
  section?: StorePageSection;
  configOverride?: MainStoreConfig;
}) {
  const { mainStore } = useCms();
  const isMobile = useIsMobileViewport();
  const activeConfig = configOverride || mainStore;
  const defaultEmblem = defaultMainStoreConfig.heroConfig?.emblemImage || "/products/store-redesign/hero-store-emblem.webp";
  const hero = {
    ...(defaultMainStoreConfig.heroConfig!),
    ...(activeConfig?.heroConfig || {}),
  };

  const titleLead = hero.titleLead?.trim() || section?.heading?.trim() || "Store";
  const tagline = hero.tagline?.trim() || section?.subtitle?.trim() || "Original Apple & curated tech across Ghana.";

  const rawHeroEmblem = activeConfig?.heroConfig?.emblemImage?.trim() || "";
  const sectionDesktop = section?.desktopImage?.trim() || "";
  const sectionMobile = section?.mobileImage?.trim() || "";
  const isHeroCustomized = Boolean(rawHeroEmblem && rawHeroEmblem !== defaultEmblem);
  const isSectionCustomized = Boolean(sectionDesktop && sectionDesktop !== defaultEmblem);

  const desktopEmblem = isHeroCustomized
    ? rawHeroEmblem
    : isSectionCustomized
    ? sectionDesktop
    : rawHeroEmblem || sectionDesktop || defaultEmblem;
  const emblemSrc = isMobile && sectionMobile ? sectionMobile : desktopEmblem;
  const emblemAlt = hero.emblemAlt || section?.imageAlt || "Buy & Sell GH Store emblem";
  const effectivePresentation = hero.emblemPresentation || section?.imagePresentation;

  const supportLabel = hero.supportLabel?.trim() || section?.buttonLabel?.trim() || "Chat on WhatsApp";
  const supportUrl = hero.supportUrl?.trim() || intentWhatsAppUrl("general");
  const isSupportExternal = /^https?:\/\//i.test(supportUrl);

  const showroomLabel =
    hero.showroomLabel?.trim() || section?.secondaryButtonLabel?.trim() || "Visit Dome Pillar 2";
  const showroomUrl = hero.showroomUrl?.trim() || section?.secondaryButtonDestination?.trim() || "/contact";
  const isShowroomExternal = /^https?:\/\//i.test(showroomUrl);

  const bgStyle = resolveBuiltInSectionBgStyle(section?.backgroundColor);
  const resolvedSectionBg = section?.backgroundColor || "#f5f5f7";
  const resolvedEmblemSrc = resolveEffectiveImageUrl(emblemSrc, effectivePresentation);

  return (
    <section
      className="store-intro-section store-intro-editorial"
      aria-labelledby="store-intro-title"
      style={bgStyle}
      data-section-id={section?.id || "section-store-intro"}
    >
      <div className="store-intro-container store-intro-editorial-grid">
        <div className="store-intro-left">
          <h1 id="store-intro-title" className="store-intro-wordmark">
            {titleLead}
          </h1>
        </div>

        <div
          className="store-intro-center"
          aria-hidden={!emblemSrc}
          style={resolveImageFrameStyle(effectivePresentation, { isMobile })}
        >
          {resolvedEmblemSrc && (
            <img
              src={resolvedEmblemSrc}
              alt={emblemAlt}
              loading="eager"
              decoding="async"
              fetchPriority="high"
              className="store-intro-emblem-img"
              style={resolveImagePresentationStyle(effectivePresentation, {
                isMobile,
                defaultFit: "contain",
                sectionBackground: resolvedSectionBg,
              })}
            />
          )}
        </div>

        <div className="store-intro-right" aria-label="Store mission and direct support links">
          <p className="store-intro-tagline">{tagline}</p>

          <div className="store-intro-links">
            {isSupportExternal ? (
              <a
                href={supportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="store-intro-action-link"
              >
                <span>{supportLabel}</span>
                <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />
              </a>
            ) : (
              <Link to={supportUrl} className="store-intro-action-link">
                <span>{supportLabel}</span>
                <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />
              </Link>
            )}

            {isShowroomExternal ? (
              <a
                href={showroomUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="store-intro-action-link"
              >
                <span>{showroomLabel}</span>
                <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />
              </a>
            ) : (
              <Link to={showroomUrl} className="store-intro-action-link">
                <span>{showroomLabel}</span>
                <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
