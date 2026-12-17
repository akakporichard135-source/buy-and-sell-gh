import {
  ChevronLeft,
  ChevronRight,
  MapPin,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  DEFAULT_LEARN_MORE_BLOCK_ORDER,
  type EditorialImage,
  type EditorialStory,
  type EditorialTone,
  type LearnMoreBlockKey,
} from "../catalog/editorialStories";
import { getLearnMoreInteractiveExperience } from "../catalog/learnMoreModules";
import { defaultEditorialShowcases } from "../catalog/minimalEditorialSections";
import { useResolvedMediaUrl } from "../cms/localMediaStore";
import { useUnifiedStudioImageUrl } from "../cms/unifiedProductCutout";
import {
  resolveEffectiveImageUrl,
  resolveImageFrameStyle,
  resolveImagePresentationStyle,
} from "../cms/imagePresentation";
import { sectionsAt, type LearnMoreSection } from "../cms/learnMoreRepository";
import { useHorizontalCarousel } from "../hooks/useHorizontalCarousel";
import { buildLearnMoreJsonLd } from "../utils/structuredData";
import { CinematicVideo } from "./CinematicVideo";
import {
  LearnMoreComparisonMatrix,
  LearnMoreCuratedShelf,
  LearnMoreFeatureTabs,
  LearnMoreFinishStudio,
} from "./LearnMoreInteractiveModules";
import { LearnMoreSections } from "./LearnMoreSections";
import { SEO } from "./SEO";
import "../styles/editorial-product-story.css";
import "../styles/minimal-editorial-story.css";

function toneBackgroundHex(tone?: EditorialTone): string {
  switch (tone) {
    case "ink":
      return "#000000";
    case "plum":
      return "#392b38";
    case "blue":
      return "#dceaf0";
    case "sage":
      return "#e0e9e6";
    default:
      return "#ffffff";
  }
}

function StoryActionLink({
  to,
  label,
  className,
}: {
  to: string;
  label: string;
  className: string;
}) {
  if (/^https?:\/\//i.test(to)) {
    return (
      <a className={className} href={to} target="_blank" rel="noopener noreferrer">
        {label}
      </a>
    );
  }
  return (
    <Link className={className} to={to || "/store"}>
      {label}
    </Link>
  );
}

function ResolvedEditorialImg({
  image,
  className,
  loading = "eager",
  sectionBackground = "#ffffff",
  isMobile = false,
}: {
  image: EditorialImage;
  className?: string;
  loading?: "eager" | "lazy";
  sectionBackground?: string;
  isMobile?: boolean;
}) {
  const effectiveRaw = resolveEffectiveImageUrl(image.src, image.imagePresentation);
  const effectiveMobileRaw = image.mobileSrc
    ? resolveEffectiveImageUrl(image.mobileSrc, image.imagePresentation)
    : undefined;
  const { resolvedUrl } = useResolvedMediaUrl(effectiveRaw);
  const { resolvedUrl: resolvedMobile } = useResolvedMediaUrl(effectiveMobileRaw);
  const baseSrc = resolvedUrl || effectiveRaw;
  const baseMobile = resolvedMobile || effectiveMobileRaw;
  const { src, isUnifiedCutout } = useUnifiedStudioImageUrl(baseSrc, image.imagePresentation, {
    sectionBackground,
    fit: image.fit || "contain",
    isMobile,
  });
  const { src: effectiveMobile } = useUnifiedStudioImageUrl(baseMobile, image.imagePresentation, {
    sectionBackground,
    fit: image.fit || "contain",
    isMobile: true,
    enabled: Boolean(baseMobile),
  });
  if (!src) return null;

  const fitClass = image.fit === "cover" ? "editorial-image-cover" : "editorial-image-contain";
  const mergedClass = [fitClass, className].filter(Boolean).join(" ");
  const style: React.CSSProperties | undefined = image.imagePresentation
    ? resolveImagePresentationStyle(image.imagePresentation, {
        isMobile,
        defaultFit: image.fit || "contain",
        defaultPosition: image.position || "center",
        sectionBackground,
        baseStyle: {
          objectFit: image.fit || "contain",
          objectPosition: image.position || "center",
        },
      })
    : {
        objectFit: image.fit || "contain",
        objectPosition: image.position || "center",
      };

  const frameStyle = resolveImageFrameStyle(image.imagePresentation, {
    isMobile,
    clearContainerTintOnInherit: true,
  });

  const mediaEl = effectiveMobile ? (
    <picture>
      <source media="(max-width: 768px)" srcSet={effectiveMobile} />
      <img
        src={src}
        alt={image.alt}
        className={mergedClass}
        style={style}
        data-unified-cutout={isUnifiedCutout ? "true" : undefined}
        loading={loading}
        decoding="async"
      />
    </picture>
  ) : (
    <img
      src={src}
      alt={image.alt}
      className={mergedClass}
      style={style}
      data-unified-cutout={isUnifiedCutout ? "true" : undefined}
      loading={loading}
      decoding="async"
    />
  );

  if (frameStyle) {
    return (
      <div
        className="w-full h-full flex items-center justify-center overflow-hidden"
        style={frameStyle}
      >
        {mediaEl}
      </div>
    );
  }

  return mediaEl;
}

function resolveExploreAllPath(story: EditorialStory): { label: string; to: string } {
  const slug = story.slug.toLowerCase();
  const buy = (story.buyPath || "").toLowerCase();
  if (buy.includes("/buy-mac") || slug.includes("mac")) return { label: "Explore all Mac", to: "/mac" };
  if (buy.includes("/buy-ipad") || slug.includes("ipad")) return { label: "Explore all iPad", to: "/ipad" };
  if (buy.includes("/buy-iphone") || slug.includes("iphone")) return { label: "Explore all iPhone", to: "/iphone" };
  if (buy.includes("/buy-watch") || slug.includes("watch")) return { label: "Explore all Apple Watch", to: "/watch" };
  if (buy.includes("/buy-airpods") || slug.includes("airpod")) return { label: "Explore all AirPods", to: "/airpods" };
  return { label: "Browse Buy & Sell GH Store", to: "/store" };
}

const ASSURANCE_ICONS = [ShieldCheck, MapPin, Wallet, RefreshCw] as const;

const DEFAULT_ASSURANCE_CARDS = [
  {
    title: "Verified Original Hardware",
    description:
      "Every sealed Brand New and inspected UK Used device is verified for authenticity, serial integrity, and warranty support.",
  },
  {
    title: "Dome Pillar 2 & Ghana Delivery",
    description:
      "Collect in person at our Dome Pillar 2 showroom in Accra or arrange fast doorstep dispatch anywhere across Ghana.",
  },
  {
    title: "Flexible Local Payments",
    description:
      "Checkout smoothly with Mobile Money (MTN, Telecel, AT), Payment on Pickup, or Pay on Delivery upon confirmation.",
  },
  {
    title: "Trade-In & Installments",
    description:
      "Offset your upgrade with fair trade-in credit or ask our team about structured monthly installment options.",
  },
];

export function MinimalEditorialProductStory({
  story,
  sections,
}: {
  story: EditorialStory;
  sections?: LearnMoreSection[];
}) {
  const highlights = useMemo(
    () => (story.highlights || []).filter((hl) => hl.enabled !== false),
    [story.highlights]
  );
  const chapters = useMemo(
    () => (story.chapters || []).filter((ch) => ch.enabled !== false),
    [story.chapters]
  );
  const infoItems = useMemo(
    () => (story.information?.enabled === false ? [] : story.information?.items || []),
    [story.information]
  );

  // Preserve ALL owner-published sections; only fall back to defaultEditorialShowcases when no chapters/highlights exist
  const showcases = useMemo(() => {
    if (Array.isArray(sections)) {
      return sections.filter((s) => s.enabled !== false);
    }
    if (chapters.length > 0 || highlights.length > 0) {
      return [];
    }
    return defaultEditorialShowcases(story);
  }, [sections, chapters.length, highlights.length, story]);

  const isDark = story.heroTone === "ink" || story.heroTone === "plum";
  const heroIsFullWidth = story.hero?.layout === "full-width";
  const exploreAll = resolveExploreAllPath(story);

  const heroEffectiveRaw = resolveEffectiveImageUrl(
    story.hero?.src || story.hero?.posterSrc,
    story.hero?.imagePresentation
  );
  const heroMobileEffectiveRaw = story.hero?.mobileSrc
    ? resolveEffectiveImageUrl(story.hero.mobileSrc, story.hero?.imagePresentation)
    : undefined;
  const { resolvedUrl: resolvedHeroImg } = useResolvedMediaUrl(heroEffectiveRaw);
  const { resolvedUrl: resolvedHeroMobileImg } = useResolvedMediaUrl(heroMobileEffectiveRaw);
  const heroBgForCutout =
    story.backgroundGradient ||
    story.backgroundColor ||
    (isDark ? "#000000" : (story.hero?.fit || "contain") === "contain" ? "#ffffff" : "#f5f5f7");
  const { src: unifiedHeroImg } = useUnifiedStudioImageUrl(
    resolvedHeroImg || heroEffectiveRaw,
    story.hero?.imagePresentation,
    {
      sectionBackground: heroBgForCutout,
      fit: story.hero?.fit || "contain",
      isMobile: false,
    }
  );
  const { src: unifiedHeroMobileImg } = useUnifiedStudioImageUrl(
    resolvedHeroMobileImg || heroMobileEffectiveRaw,
    story.hero?.imagePresentation,
    {
      sectionBackground: heroBgForCutout,
      fit: story.hero?.fit || "contain",
      isMobile: true,
      enabled: Boolean(resolvedHeroMobileImg || heroMobileEffectiveRaw),
    }
  );
  const { resolvedUrl: resolvedHeroVideo } = useResolvedMediaUrl(story.hero?.videoSrc);
  const { resolvedUrl: resolvedHeroMobileVideo } = useResolvedMediaUrl(story.hero?.mobileVideoSrc);
  const { resolvedUrl: resolvedHeroPoster } = useResolvedMediaUrl(story.hero?.posterSrc);

  const { resolvedUrl: resolvedFilmSrc } = useResolvedMediaUrl(story.cinematicVideo?.src);
  const { resolvedUrl: resolvedFilmMobileSrc } = useResolvedMediaUrl(
    story.cinematicVideo?.mobileSrc
  );
  const { resolvedUrl: resolvedFilmPoster } = useResolvedMediaUrl(story.cinematicVideo?.poster);

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth <= 768 : false
  );
  const [heroVideoFailed, setHeroVideoFailed] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
  const [heroVideoPaused, setHeroVideoPaused] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
  const heroVideoRef = useRef<HTMLVideoElement>(null);

  const highlightsCarousel = useHorizontalCarousel<HTMLDivElement>({
    itemSelector: ".editorial-highlight",
    itemCount: highlights.length,
  });

  useEffect(() => {
    setHeroVideoFailed(false);
  }, [resolvedHeroVideo, resolvedHeroMobileVideo]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotionPreference = () => {
      setPrefersReducedMotion(motionPreference.matches);
      if (motionPreference.matches) {
        heroVideoRef.current?.pause();
        setHeroVideoPaused(true);
      }
    };
    syncMotionPreference();
    motionPreference.addEventListener("change", syncMotionPreference);
    return () => motionPreference.removeEventListener("change", syncMotionPreference);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const activeHeroVideo =
    isMobile && resolvedHeroMobileVideo
      ? resolvedHeroMobileVideo
      : resolvedHeroVideo || resolvedHeroMobileVideo;
  const activeHeroPoster =
    resolvedHeroPoster ||
    (isMobile && resolvedHeroMobileImg ? resolvedHeroMobileImg : resolvedHeroImg) ||
    undefined;
  const shouldRenderHeroVideo =
    (story.hero?.mediaMode === "video" || Boolean(activeHeroVideo)) &&
    Boolean(activeHeroVideo) &&
    !heroVideoFailed;

  const heroCustomStyle: React.CSSProperties | undefined =
    story.backgroundGradient || story.backgroundColor
      ? {
          ...(story.backgroundColor ? { backgroundColor: story.backgroundColor } : {}),
          ...(story.backgroundGradient ? { backgroundImage: story.backgroundGradient } : {}),
        }
      : undefined;

  const toggleHeroPlayback = () => {
    const el = heroVideoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().then(() => setHeroVideoPaused(false)).catch(() => {});
    } else {
      el.pause();
      setHeroVideoPaused(true);
    }
  };

  const interactive = useMemo(
    () =>
      story.cmsInteractiveManaged
        ? story.interactive
        : story.interactive ?? getLearnMoreInteractiveExperience(story.slug),
    [story.cmsInteractiveManaged, story.interactive, story.slug]
  );

  const hiddenSet = useMemo(() => {
    const set = new Set<LearnMoreBlockKey>();
    const map = story.hiddenBlocks;
    if (map) {
      for (const [k, v] of Object.entries(map)) {
        if (v) set.add(k as LearnMoreBlockKey);
      }
    }
    return set;
  }, [story.hiddenBlocks]);

  const effectiveBlockOrder = useMemo<LearnMoreBlockKey[]>(() => {
    const custom = Array.isArray(story.blockOrder) ? story.blockOrder : [];
    const seen = new Set<LearnMoreBlockKey>();
    const out: LearnMoreBlockKey[] = [];
    for (const key of custom) {
      if (DEFAULT_LEARN_MORE_BLOCK_ORDER.includes(key) && !seen.has(key)) {
        seen.add(key);
        out.push(key);
      }
    }
    for (const key of DEFAULT_LEARN_MORE_BLOCK_ORDER) {
      if (!seen.has(key)) {
        seen.add(key);
        out.push(key);
      }
    }
    return out;
  }, [story.blockOrder]);

  const handledPlacements = ["after-hero", "after-highlights", "after-film", "end"];
  const afterHeroSections = useMemo(
    () => sectionsAt(showcases, "after-hero"),
    [showcases]
  );
  const afterHighlightsSections = useMemo(
    () => sectionsAt(showcases, "after-highlights"),
    [showcases]
  );
  const afterFilmSections = useMemo(
    () => sectionsAt(showcases, "after-film"),
    [showcases]
  );
  const endSections = useMemo(
    () => sectionsAt(showcases, "end", handledPlacements),
    [showcases]
  );

  const showHighlights =
    !hiddenSet.has("highlights") &&
    story.highlightsHeader?.enabled !== false &&
    highlights.length > 0;
  const showFinishStudio =
    !hiddenSet.has("finish-showcase") &&
    Boolean(interactive?.finishShowcase) &&
    interactive?.finishShowcase?.enabled !== false &&
    (interactive?.finishShowcase?.finishes?.length || 0) > 0;
  const showFilm =
    !hiddenSet.has("cinematic-video") &&
    Boolean(story.cinematicVideo && (resolvedFilmSrc || resolvedFilmPoster));
  const showFeatureTabs =
    !hiddenSet.has("feature-tabs") &&
    Boolean(interactive?.featureTabs) &&
    interactive?.featureTabs?.enabled !== false &&
    (interactive?.featureTabs?.tabs?.length || 0) > 0;
  const showChapters = !hiddenSet.has("chapters") && chapters.length > 0;
  const showComparison =
    !hiddenSet.has("comparison") &&
    Boolean(interactive?.comparison) &&
    interactive?.comparison?.enabled !== false &&
    (interactive?.comparison?.columns?.length || 0) > 0;
  const showInformation = !hiddenSet.has("information") && infoItems.length > 0;
  const showCuratedShelf =
    !hiddenSet.has("curated-shelf") &&
    Boolean(interactive?.curatedShowcase) &&
    interactive?.curatedShowcase?.enabled !== false &&
    (interactive?.curatedShowcase?.items?.length || 0) > 0;
  const showAssurance = !hiddenSet.has("assurance") && story.assurance?.enabled !== false;
  const showFinalBanner = !hiddenSet.has("final-banner") && story.finalBanner?.enabled !== false;

  const navLinks = useMemo(() => {
    const links: Array<{ href: string; label: string }> = [{ href: "#overview", label: "Overview" }];
    for (const key of effectiveBlockOrder) {
      if (key === "highlights" && showHighlights) links.push({ href: "#highlights", label: "Highlights" });
      if (key === "finish-showcase" && showFinishStudio) links.push({ href: "#finishes", label: "Finishes" });
      if (key === "feature-tabs" && showFeatureTabs) links.push({ href: "#deep-dive", label: "Deep Dive" });
      if (key === "chapters" && showChapters) links.push({ href: "#features", label: "Features" });
      if (key === "comparison" && showComparison) links.push({ href: "#compare", label: "Compare" });
      if (key === "curated-shelf" && showCuratedShelf) links.push({ href: "#shop-related", label: "Shop" });
      if (key === "information" && showInformation) {
        links.push({ href: "#details", label: "Details" });
      }
    }
    return links;
  }, [
    effectiveBlockOrder,
    showHighlights,
    showFinishStudio,
    showFeatureTabs,
    showChapters,
    showComparison,
    showCuratedShelf,
    showInformation,
  ]);

  const seoImage = resolvedHeroImg || resolvedHeroPoster || story.hero?.src;
  const canonicalPath =
    story.customRoute ||
    (typeof window !== "undefined" ? window.location.pathname : `/learn-more/${story.slug}`);
  const storyJsonLd = useMemo(
    () => buildLearnMoreJsonLd(story, canonicalPath, seoImage),
    [story, canonicalPath, seoImage]
  );

  const assuranceCards =
    story.assurance?.items && story.assurance.items.length > 0
      ? story.assurance.items
      : DEFAULT_ASSURANCE_CARDS;

  const renderOrderedBlock = (key: LearnMoreBlockKey) => {
    switch (key) {
      case "highlights":
        return showHighlights ? (
          <section
            id="highlights"
            className="editorial-highlights minimal-editorial-highlights"
            aria-labelledby="editorial-highlights-heading"
            data-testid="learn-more-highlights-section"
          >
            <div className="editorial-highlights-heading">
              <div>
                <p className="minimal-editorial-eyebrow">
                  {story.highlightsHeader?.eyebrow || "Highlights"}
                </p>
                <h2 id="editorial-highlights-heading">
                  {story.highlightsHeader?.title || "Get the highlights."}
                </h2>
              </div>
              <div className="editorial-rail-controls" aria-label="Highlights carousel controls">
                <button
                  type="button"
                  aria-label="Previous highlight"
                  onClick={highlightsCarousel.scrollPrev}
                  disabled={!highlightsCarousel.canScrollLeft}
                >
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Next highlight"
                  onClick={highlightsCarousel.scrollNext}
                  disabled={!highlightsCarousel.canScrollRight}
                >
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div
              ref={highlightsCarousel.trackRef}
              className={`editorial-highlight-rail ${highlightsCarousel.isDragging ? "is-dragging" : ""}`}
              role="region"
              aria-label={`${story.name} feature highlights`}
              tabIndex={0}
              {...highlightsCarousel.trackHandlers}
            >
              {highlights.map((item, idx) => (
                <article
                  key={`${item.label}-${idx}`}
                  className={`editorial-highlight editorial-tone-${item.tone || "light"}`}
                >
                  <div className="editorial-highlight-copy">
                    <p className="editorial-eyebrow">{item.label}</p>
                    <h3>{item.title}</h3>
                  </div>
                  {item.image?.src ? (
                    <div className="editorial-highlight-art">
                      <ResolvedEditorialImg
                        image={item.image}
                        loading="eager"
                        sectionBackground={toneBackgroundHex(item.tone)}
                        isMobile={isMobile}
                      />
                    </div>
                  ) : null}
                </article>
              ))}
            </div>

            {highlightsCarousel.hasOverflow && (
              <div className="minimal-carousel-progress-wrap" aria-hidden="true">
                <div className="minimal-carousel-progress-track">
                  <div
                    className="minimal-carousel-progress-fill"
                    style={{
                      width: `${Math.max(18, Math.round(highlightsCarousel.scrollProgress * 100))}%`,
                    }}
                  />
                </div>
                <span className="minimal-carousel-hint">
                  Swipe or use arrows to explore all {highlights.length} highlights
                </span>
              </div>
            )}
          </section>
        ) : null;

      case "finish-showcase":
        return (
          <>
            {showFinishStudio && interactive?.finishShowcase && (
              <LearnMoreFinishStudio
                showcase={interactive.finishShowcase}
                defaultBuyPath={story.buyPath}
              />
            )}
            {afterHighlightsSections.length > 0 && (
              <LearnMoreSections sections={afterHighlightsSections} />
            )}
          </>
        );

      case "cinematic-video":
        return (
          <>
            {showFilm && story.cinematicVideo && (
              <section className="minimal-editorial-film" aria-label={`${story.name} film`}>
                {(story.cinematicVideo.headline || story.cinematicVideo.subheadline) && (
                  <div className="minimal-editorial-film-copy">
                    {story.cinematicVideo.eyebrow && (
                      <p className="minimal-editorial-eyebrow">{story.cinematicVideo.eyebrow}</p>
                    )}
                    {story.cinematicVideo.headline && <h2>{story.cinematicVideo.headline}</h2>}
                    {story.cinematicVideo.subheadline && <p>{story.cinematicVideo.subheadline}</p>}
                  </div>
                )}
                <div className="minimal-editorial-film-media">
                  <CinematicVideo
                    src={resolvedFilmSrc || story.cinematicVideo.src}
                    mobileSrc={resolvedFilmMobileSrc || story.cinematicVideo.mobileSrc}
                    poster={resolvedFilmPoster || story.cinematicVideo.poster}
                    alt={story.cinematicVideo.alt}
                    aspectRatio={story.cinematicVideo.aspectRatio || "16/9"}
                    isClean={story.cinematicVideo.isClean}
                    fit={story.cinematicVideo.fit || "contain"}
                    loopStart={story.cinematicVideo.loopStart}
                    loopEnd={story.cinematicVideo.loopEnd}
                    playbackRate={story.cinematicVideo.playbackRate}
                    mobileLoopStart={story.cinematicVideo.mobileLoopStart}
                    mobileLoopEnd={story.cinematicVideo.mobileLoopEnd}
                    mobilePlaybackRate={story.cinematicVideo.mobilePlaybackRate}
                    priority
                  />
                </div>
              </section>
            )}
            {afterFilmSections.length > 0 && <LearnMoreSections sections={afterFilmSections} />}
          </>
        );

      case "feature-tabs":
        return showFeatureTabs && interactive?.featureTabs ? (
          <LearnMoreFeatureTabs group={interactive.featureTabs} />
        ) : null;

      case "chapters":
        return showChapters ? (
          <div id="features" className="minimal-editorial-chapters" data-testid="learn-more-chapters">
            {chapters.map((chapter, index) => {
              const isStage = chapter.layout === "stage";
              const toneClass = `editorial-tone-${chapter.tone || (index % 2 === 0 ? "light" : "ink")}`;
              return (
                <section
                  key={chapter.id || `chapter-${index}`}
                  id={chapter.id}
                  className={`editorial-chapter ${toneClass}`}
                  aria-labelledby={`chapter-title-${chapter.id || index}`}
                >
                  <div className={isStage ? "editorial-chapter-stage" : "editorial-chapter-split"}>
                    <div className="editorial-chapter-copy">
                      {chapter.label ? <p className="editorial-eyebrow">{chapter.label}</p> : null}
                      <h2 id={`chapter-title-${chapter.id || index}`}>{chapter.title}</h2>
                      {chapter.copy ? (
                        <p className="editorial-chapter-description">{chapter.copy}</p>
                      ) : null}
                      {chapter.metric ? (
                        <div className="editorial-chapter-metric">
                          <span className="editorial-metric-val">{chapter.metric.value}</span>
                          <span className="editorial-metric-lbl">{chapter.metric.label}</span>
                        </div>
                      ) : null}
                      {chapter.pills && chapter.pills.length > 0 ? (
                        <div className="editorial-chapter-pills">
                          {chapter.pills.map((pill) => (
                            <span key={pill} className="editorial-chapter-pill">
                              {pill}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    {chapter.image?.src ? (
                      <div className="editorial-chapter-art">
                        <ResolvedEditorialImg
                          image={chapter.image}
                          loading="eager"
                          sectionBackground={toneBackgroundHex(
                            chapter.tone || (index % 2 === 0 ? "light" : "ink")
                          )}
                          isMobile={isMobile}
                        />
                      </div>
                    ) : null}
                  </div>
                </section>
              );
            })}
          </div>
        ) : null;

      case "comparison":
        return (
          <>
            {showComparison && interactive?.comparison && (
              <LearnMoreComparisonMatrix matrix={interactive.comparison} />
            )}
            {endSections.length > 0 && <LearnMoreSections sections={endSections} />}
          </>
        );

      case "information":
        return showInformation ? (
          <section
            id="details"
            className="editorial-information minimal-editorial-info"
            aria-labelledby="editorial-info-title"
            data-testid="learn-more-info-section"
          >
            <div className="editorial-info-container">
              <div className="editorial-info-header">
                <p className="editorial-eyebrow minimal-editorial-eyebrow">
                  {story.information?.eyebrow || "EVERYTHING TO KNOW"}
                </p>
                <h2 id="editorial-info-title">
                  {story.information?.title || `Designed around what matters most.`}
                </h2>
                {story.information?.intro ? (
                  <p className="minimal-editorial-info-intro">{story.information.intro}</p>
                ) : null}
              </div>
              <div className="minimal-editorial-info-grid">
                {infoItems.map((item, idx) => (
                  <article key={`${item.category}-${idx}`} className="minimal-editorial-info-card">
                    <span className="minimal-editorial-info-cat">{item.category}</span>
                    <h3>{item.heading}</h3>
                    <p>{item.description}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>
        ) : null;

      case "curated-shelf":
        return showCuratedShelf && interactive?.curatedShowcase ? (
          <LearnMoreCuratedShelf shelf={interactive.curatedShowcase} />
        ) : null;

      case "assurance":
        return showAssurance ? (
          <section className="minimal-editorial-assurance" aria-label="Why shop with Buy & Sell GH">
            <div className="minimal-editorial-assurance-inner">
              <div className="minimal-editorial-assurance-head">
                <p className="minimal-editorial-eyebrow">
                  {story.assurance?.eyebrow || "BUY & SELL GH ACCRA"}
                </p>
                <h2>
                  {story.assurance?.title || `Why buy ${story.name} from Buy & Sell GH.`}
                </h2>
              </div>
              <div className="minimal-editorial-assurance-grid">
                {assuranceCards.map((card, idx) => {
                  const Icon = ASSURANCE_ICONS[idx % ASSURANCE_ICONS.length];
                  return (
                    <article key={`${card.title}-${idx}`} className="minimal-editorial-assurance-card">
                      <Icon size={22} aria-hidden="true" />
                      <h3>{card.title}</h3>
                      <p>{card.description}</p>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        ) : null;

      case "final-banner":
        return showFinalBanner ? (
          <section className="minimal-editorial-final" aria-label={`${story.name} purchase`}>
            {story.finalImage?.src ? (
              <div className="minimal-editorial-final-media">
                <ResolvedEditorialImg
                  image={story.finalImage}
                  loading="eager"
                  sectionBackground="#f5f5f7"
                  isMobile={isMobile}
                />
              </div>
            ) : null}
            <p className="minimal-editorial-eyebrow">
              {story.finalBanner?.eyebrow || story.eyebrow || "BUY & SELL GH"}
            </p>
            <h2>{story.finalBanner?.title || story.name}</h2>
            <p className="minimal-editorial-final-sub">
              {story.finalBanner?.subtitle || story.tagline}
            </p>
            <div className="minimal-editorial-hero-actions">
              <StoryActionLink
                to={story.buyPath || "/store"}
                label={story.buyLabel ?? "Buy"}
                className="minimal-editorial-buy"
              />
              <StoryActionLink
                to={story.secondaryPath || exploreAll.to}
                label={story.secondaryLabel || exploreAll.label}
                className="minimal-editorial-secondary-cta"
              />
            </div>
          </section>
        ) : null;

      default:
        return null;
    }
  };

  return (
    <div className={`minimal-editorial-story editorial-story minimal-editorial-story-${story.slug}`}>
      <SEO
        title={`${story.name} | Learn More`}
        description={`${story.name}. ${story.tagline} Explore key features and shop authentic Apple hardware with Buy & Sell GH in Accra.`}
        image={seoImage}
        type="article"
        jsonLd={storyJsonLd}
      />

      {/* Sticky Product Sub-Navigation */}
      <nav
        className={`minimal-editorial-subnav ${isDark ? "is-dark" : "is-light"}`}
        aria-label={`${story.name} sections`}
      >
        <div className="minimal-editorial-subnav-inner">
          <a href="#overview" className="minimal-editorial-subnav-title">
            {story.name}
          </a>
          <div className="minimal-editorial-subnav-links">
            {navLinks.map((item) => (
              <a key={item.href} href={item.href} className="minimal-editorial-subnav-link">
                {item.label}
              </a>
            ))}
          </div>
          {story.buyPath ? (
            <StoryActionLink
              to={story.buyPath}
              label={story.buyLabel ?? "Buy"}
              className="minimal-editorial-subnav-buy"
            />
          ) : null}
        </div>
      </nav>

      {/* Hero Section */}
      <section
        id="overview"
        className={`minimal-editorial-hero ${isDark ? "is-dark" : "is-light"} ${
          heroIsFullWidth ? "is-full-width" : ""
        }`}
        data-hero-fit={story.hero?.fit || "contain"}
        style={heroCustomStyle}
        data-testid="learn-more-hero-section"
        aria-labelledby="minimal-editorial-title"
      >
        <div className="minimal-editorial-copy">
          {story.eyebrow ? <p className="minimal-editorial-eyebrow">{story.eyebrow}</p> : null}
          <h1 id="minimal-editorial-title">{story.name}</h1>
          {story.tagline ? <p className="minimal-editorial-tagline">{story.tagline}</p> : null}
          {story.introText ? (
            <p className="minimal-editorial-intro" data-testid="learn-more-hero-intro">
              {story.introText}
            </p>
          ) : null}
          <div className="minimal-editorial-hero-actions">
            {story.buyPath ? (
              <StoryActionLink
                to={story.buyPath}
                label={story.buyLabel ?? "Buy"}
                className="minimal-editorial-buy"
              />
            ) : null}
            {story.secondaryLabel && story.secondaryPath ? (
              <StoryActionLink
                to={story.secondaryPath}
                label={story.secondaryLabel}
                className="minimal-editorial-secondary-cta"
              />
            ) : null}
          </div>
        </div>

        {shouldRenderHeroVideo ? (
          <div className={`minimal-editorial-hero-video-wrap ${heroIsFullWidth ? "is-full-bleed" : ""}`}>
            <video
              ref={heroVideoRef}
              key={activeHeroVideo}
              data-testid="learn-more-hero-video"
              className="minimal-editorial-hero-video"
              src={activeHeroVideo}
              poster={activeHeroPoster}
              autoPlay={story.hero?.autoplay !== false && !prefersReducedMotion}
              muted={story.hero?.muted !== false}
              loop={story.hero?.loop !== false}
              controls={Boolean(story.hero?.controls)}
              playsInline
              preload="metadata"
              onPlay={() => setHeroVideoPaused(false)}
              onPause={() => setHeroVideoPaused(true)}
              onError={() => setHeroVideoFailed(true)}
              style={{
                objectFit: story.hero?.fit || "cover",
                objectPosition: story.hero?.position || "center",
              }}
            />
            {!story.hero?.controls && (
              <button
                type="button"
                className="minimal-editorial-video-toggle"
                onClick={toggleHeroPlayback}
                aria-label={heroVideoPaused ? "Play hero video" : "Pause hero video"}
              >
                {heroVideoPaused ? <Play size={14} /> : <Pause size={14} />}
                <span>{heroVideoPaused ? "Play" : "Pause"}</span>
              </button>
            )}
          </div>
        ) : resolvedHeroImg || resolvedHeroPoster ? (
          (() => {
            const heroImgPres = resolveImagePresentationStyle(story.hero?.imagePresentation, {
              isMobile,
              defaultFit: story.hero?.fit || "contain",
              defaultPosition: story.hero?.position || "center",
              sectionBackground:
                story.backgroundGradient ||
                story.backgroundColor ||
                (isDark ? "#000000" : (story.hero?.fit || "contain") === "contain" ? "#ffffff" : "#f5f5f7"),
              baseStyle: {
                objectPosition: story.hero?.position || "center",
                objectFit: story.hero?.fit || "contain",
              },
            });
            const heroFrameStyle = resolveImageFrameStyle(story.hero?.imagePresentation, {
              isMobile,
              clearContainerTintOnInherit: true,
            });
            const effectiveHeroImg = unifiedHeroImg || resolvedHeroImg || resolvedHeroPoster || heroEffectiveRaw;
            const effectiveHeroMobileImg = unifiedHeroMobileImg || resolvedHeroMobileImg || heroMobileEffectiveRaw;
            const rawHeroEl = effectiveHeroMobileImg ? (
              <picture
                key={`${effectiveHeroImg}-${effectiveHeroMobileImg}`}
                className="minimal-editorial-hero-picture"
              >
                <source media="(max-width: 768px)" srcSet={effectiveHeroMobileImg} />
                <img
                  className={
                    heroFrameStyle
                      ? "w-full h-full max-w-full max-h-full"
                      : `minimal-editorial-hero-image ${heroIsFullWidth ? "is-full-bleed" : ""}`
                  }
                  src={effectiveHeroImg}
                  alt={story.hero?.alt || story.name}
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                  style={heroImgPres}
                />
              </picture>
            ) : (
              <img
                key={effectiveHeroImg}
                className={
                  heroFrameStyle
                    ? "w-full h-full max-w-full max-h-full"
                    : `minimal-editorial-hero-image ${heroIsFullWidth ? "is-full-bleed" : ""}`
                }
                src={effectiveHeroImg}
                alt={story.hero?.alt || story.name}
                loading="eager"
                fetchPriority="high"
                decoding="async"
                style={heroImgPres}
              />
            );
            return heroFrameStyle ? (
              <div
                className={`minimal-editorial-hero-image overflow-hidden ${
                  heroIsFullWidth ? "is-full-bleed" : ""
                }`}
                data-image-frame-bg="custom"
                style={heroFrameStyle}
              >
                {rawHeroEl}
              </div>
            ) : (
              rawHeroEl
            );
          })()
        ) : null}
      </section>

      {/* Admin Custom Sections placed immediately after Hero */}
      {afterHeroSections.length > 0 && <LearnMoreSections sections={afterHeroSections} />}

      {/* Ordered Editorial & Interactive Blocks */}
      {effectiveBlockOrder.map((blockKey) => (
        <Fragment key={blockKey}>{renderOrderedBlock(blockKey)}</Fragment>
      ))}
    </div>
  );
}
