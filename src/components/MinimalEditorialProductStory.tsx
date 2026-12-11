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
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { EditorialImage, EditorialStory, EditorialTone } from "../catalog/editorialStories";
import { getLearnMoreInteractiveExperience } from "../catalog/learnMoreModules";
import { defaultEditorialShowcases } from "../catalog/minimalEditorialSections";
import { useResolvedMediaUrl } from "../cms/localMediaStore";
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
  const { resolvedUrl } = useResolvedMediaUrl(image.src);
  const { resolvedUrl: resolvedMobile } = useResolvedMediaUrl(image.mobileSrc);
  const rawSrc = resolvedUrl || image.src;
  const src = resolveEffectiveImageUrl(rawSrc, image.imagePresentation);
  if (!src) return null;
  const effectiveMobile = resolvedMobile
    ? resolveEffectiveImageUrl(resolvedMobile, image.imagePresentation)
    : undefined;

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

  if (effectiveMobile) {
    return (
      <picture>
        <source media="(max-width: 768px)" srcSet={effectiveMobile} />
        <img src={src} alt={image.alt} className={mergedClass} style={style} loading={loading} decoding="async" />
      </picture>
    );
  }

  return <img src={src} alt={image.alt} className={mergedClass} style={style} loading={loading} decoding="async" />;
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

export function MinimalEditorialProductStory({
  story,
  sections,
}: {
  story: EditorialStory;
  sections?: LearnMoreSection[];
}) {
  const highlights = useMemo(() => story.highlights || [], [story.highlights]);
  const chapters = useMemo(() => story.chapters || [], [story.chapters]);
  const infoItems = useMemo(() => story.information?.items || [], [story.information]);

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

  const { resolvedUrl: resolvedHeroImg } = useResolvedMediaUrl(story.hero?.src);
  const { resolvedUrl: resolvedHeroMobileImg } = useResolvedMediaUrl(story.hero?.mobileSrc);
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
  const [heroVideoPaused, setHeroVideoPaused] = useState(false);
  const heroVideoRef = useRef<HTMLVideoElement>(null);

  const highlightsCarousel = useHorizontalCarousel<HTMLDivElement>({
    itemSelector: ".editorial-highlight",
    itemCount: highlights.length,
  });

  useEffect(() => {
    setHeroVideoFailed(false);
  }, [resolvedHeroVideo, resolvedHeroMobileVideo]);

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
    () => getLearnMoreInteractiveExperience(story.slug),
    [story.slug]
  );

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

  const navLinks = [
    { href: "#overview", label: "Overview" },
    ...(highlights.length > 0 ? [{ href: "#highlights", label: "Highlights" }] : []),
    ...(interactive?.finishShowcase ? [{ href: "#finishes", label: "Finishes" }] : []),
    ...(interactive?.featureTabs ? [{ href: "#deep-dive", label: "Deep Dive" }] : []),
    ...(chapters.length > 0 ? [{ href: "#features", label: "Features" }] : []),
    ...(interactive?.comparison ? [{ href: "#compare", label: "Compare" }] : []),
    ...(interactive?.curatedShowcase ? [{ href: "#shop-related", label: "Shop" }] : []),
    ...(infoItems.length > 0 && !interactive?.curatedShowcase
      ? [{ href: "#details", label: "Details" }]
      : []),
  ];

  const seoImage = resolvedHeroImg || resolvedHeroPoster || story.hero?.src;
  const canonicalPath =
    story.customRoute ||
    (typeof window !== "undefined" ? window.location.pathname : `/learn-more/${story.slug}`);
  const storyJsonLd = useMemo(
    () => buildLearnMoreJsonLd(story, canonicalPath, seoImage),
    [story, canonicalPath, seoImage]
  );

  return (
    <main className={`minimal-editorial-story editorial-story minimal-editorial-story-${story.slug}`}>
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
            {story.buyPath ? (
              <StoryActionLink
                to={story.buyPath}
                label={story.buyLabel ?? "Buy"}
                className="minimal-editorial-subnav-buy"
              />
            ) : null}
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section
        id="overview"
        className={`minimal-editorial-hero ${isDark ? "is-dark" : "is-light"} ${
          heroIsFullWidth ? "is-full-width" : ""
        }`}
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
              autoPlay={story.hero?.autoplay !== false}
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
                story.backgroundGradient || story.backgroundColor || (isDark ? "#000000" : "#ffffff"),
              baseStyle: {
                objectPosition: story.hero?.position || "center",
                objectFit: story.hero?.fit || "contain",
              },
            });
            const heroFrameStyle = resolveImageFrameStyle(story.hero?.imagePresentation, {
              isMobile,
            });
            const effectiveHeroImg = resolveEffectiveImageUrl(
              resolvedHeroImg || resolvedHeroPoster,
              story.hero?.imagePresentation
            );
            const effectiveHeroMobileImg = resolvedHeroMobileImg
              ? resolveEffectiveImageUrl(resolvedHeroMobileImg, story.hero?.imagePresentation)
              : undefined;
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

      {/* Get the highlights. Interactive Horizontal Carousel */}
      {highlights.length > 0 && (
        <section
          id="highlights"
          className="editorial-highlights minimal-editorial-highlights"
          aria-labelledby="editorial-highlights-heading"
          data-testid="learn-more-highlights-section"
        >
          <div className="editorial-highlights-heading">
            <div>
              <p className="minimal-editorial-eyebrow">Highlights</p>
              <h2 id="editorial-highlights-heading">Get the highlights.</h2>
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
                  style={{ width: `${Math.max(18, Math.round(highlightsCarousel.scrollProgress * 100))}%` }}
                />
              </div>
              <span className="minimal-carousel-hint">Swipe or use arrows to explore all {highlights.length} highlights</span>
            </div>
          )}
        </section>
      )}

      {/* Interactive Finish & Size Studio */}
      {interactive?.finishShowcase && (
        <LearnMoreFinishStudio
          showcase={interactive.finishShowcase}
          defaultBuyPath={story.buyPath}
        />
      )}

      {/* Admin Custom Sections placed after Highlights */}
      {afterHighlightsSections.length > 0 && (
        <LearnMoreSections sections={afterHighlightsSections} />
      )}

      {/* Cinematic Product Video */}
      {story.cinematicVideo && (resolvedFilmSrc || resolvedFilmPoster) && (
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

      {/* Admin Custom Sections placed after Film */}
      {afterFilmSections.length > 0 && <LearnMoreSections sections={afterFilmSections} />}

      {/* Interactive Feature Deep-Dive Tabs */}
      {interactive?.featureTabs && (
        <LearnMoreFeatureTabs group={interactive.featureTabs} />
      )}

      {/* Deep Editorial Story Chapters */}
      {chapters.length > 0 && (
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
                        sectionBackground={toneBackgroundHex(chapter.tone || (index % 2 === 0 ? "light" : "ink"))}
                        isMobile={isMobile}
                      />
                    </div>
                  ) : null}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Interactive Side-by-Side Comparison Matrix */}
      {interactive?.comparison && (
        <LearnMoreComparisonMatrix matrix={interactive.comparison} />
      )}

      {/* Owner-Published / Admin Custom Learn More Sections (default / end placement) */}
      {endSections.length > 0 && <LearnMoreSections sections={endSections} />}

      {/* Everything to Know Information Grid */}
      {infoItems.length > 0 && (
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
      )}

      {/* Interactive Curated Products / Gift Finder Shelf */}
      {interactive?.curatedShowcase && (
        <LearnMoreCuratedShelf shelf={interactive.curatedShowcase} />
      )}

      {/* Buy & Sell GH Accra Shopping Assurance Strip */}
      <section className="minimal-editorial-assurance" aria-label="Why shop with Buy & Sell GH">
        <div className="minimal-editorial-assurance-inner">
          <div className="minimal-editorial-assurance-head">
            <p className="minimal-editorial-eyebrow">BUY &amp; SELL GH ACCRA</p>
            <h2>Why buy {story.name} from Buy &amp; Sell GH.</h2>
          </div>
          <div className="minimal-editorial-assurance-grid">
            <article className="minimal-editorial-assurance-card">
              <ShieldCheck size={22} aria-hidden="true" />
              <h3>Verified Original Hardware</h3>
              <p>Every sealed Brand New and inspected UK Used device is verified for authenticity, serial integrity, and warranty support.</p>
            </article>
            <article className="minimal-editorial-assurance-card">
              <MapPin size={22} aria-hidden="true" />
              <h3>Dome Pillar 2 &amp; Ghana Delivery</h3>
              <p>Collect in person at our Dome Pillar 2 showroom in Accra or arrange fast doorstep dispatch anywhere across Ghana.</p>
            </article>
            <article className="minimal-editorial-assurance-card">
              <Wallet size={22} aria-hidden="true" />
              <h3>Flexible Local Payments</h3>
              <p>Checkout smoothly with Mobile Money (MTN, Telecel, AT), Payment on Pickup, or Pay on Delivery upon confirmation.</p>
            </article>
            <article className="minimal-editorial-assurance-card">
              <RefreshCw size={22} aria-hidden="true" />
              <h3>Trade-In &amp; Installments</h3>
              <p>Offset your upgrade with fair trade-in credit or ask our team about structured monthly installment options.</p>
            </article>
          </div>
        </div>
      </section>

      {/* Final Conversion CTA Band */}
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
        <p className="minimal-editorial-eyebrow">{story.eyebrow || "BUY & SELL GH"}</p>
        <h2>{story.name}</h2>
        <p className="minimal-editorial-final-sub">{story.tagline}</p>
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
    </main>
  );
}
