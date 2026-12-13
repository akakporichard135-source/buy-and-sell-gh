import { Check, ChevronDown, ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { isPreviewMode } from "../admin/adminAuthorization";
import { useProductCatalog } from "../catalog/ProductCatalogContext";
import { editorialStories } from "../catalog/editorialStories";
import {
  fetchDraftLearnMore,
  fetchPublishedLearnMore,
  getCustomLearnMoreRegistryEntries,
  getPublishedLearnMoreSync,
  mergeLearnMoreWithBundled,
  refreshBundledStoryAssets,
  sectionsAt,
  type LearnMoreContent,
} from "../cms/learnMoreRepository";
import {
  familyMatchesProduct,
  getProductStory,
  productBuyPath,
  productFamilies,
  type ProductFamilyKey,
  type ProductStoryDefinition,
} from "../catalog/productExperience";
import { SEO } from "../components/SEO";
import { MinimalEditorialProductStory } from "../components/MinimalEditorialProductStory";
import { LearnMoreSections } from "../components/LearnMoreSections";
import {
  resolveEffectiveImageUrl,
  resolveImageFrameStyle,
  resolveImagePresentationStyle,
  useIsMobileViewport,
} from "../cms/imagePresentation";
import { useResolvedMediaUrl } from "../cms/localMediaStore";
import type { ImagePresentationConfig } from "../cms/types";
import type { Product } from "../types/product";
import { resolveProductImage } from "../utils/productImages";
import { useCinematicScrollAnimation } from "../hooks/useCinematicScrollAnimation";
import { subscribeToPublishedUpdates } from "../utils/imageVersioning";
import "../styles/product-experience.css";

export const STORY_SLUG_ALIASES: Record<string, string> = {
  // Homepage priority aliases
  "mac-neo": "macbook-neo",
  "macbook-neo-13": "macbook-neo",
  "home-view": "apple-home-view",
  "homeview": "apple-home-view",
  "apple-homeview": "apple-home-view",
  "gifts": "gifts-they-will-love",
  "gifts-theyll-love": "gifts-they-will-love",
  "holiday-gifts": "gifts-they-will-love",
  // Mac aliases
  "macbook-air-15-m4": "macbook-air",
  "macbook-air-13-m3": "macbook-air",
  "macbook-air-13-m4": "macbook-air",
  "macbook-air-13-m5": "macbook-air",
  "macbook-air-15-m5": "macbook-air",
  "macbook-air-13-inch-m4": "macbook-air",
  "macbook-air-15-inch-m4": "macbook-air",
  "macbook-air-13-inch-m5": "macbook-air",
  "macbook-air-15-inch-m5": "macbook-air",
  "macbook-air-13-inch-m3": "macbook-air",
  "macbook-pro-16-m4-pro-max": "macbook-pro",
  "macbook-pro-14-m4": "macbook-pro",
  "macbook-pro-14-m5": "macbook-pro",
  "macbook-pro-14-inch-m4": "macbook-pro",
  "macbook-pro-14-inch-m5": "macbook-pro",
  "macbook-pro-16-inch-m4-pro-max": "macbook-pro",
  "macbook-pro-16-inch-m5-pro-m5-max": "macbook-pro",
  "macbook-pro-14-inch-m4-pro-m4-max": "macbook-pro",
  "imac": "mac-mini",
  // iPad aliases
  "ipad-pro-13-inch-m4": "ipad-pro",
  "ipad-pro-11-inch-m4": "ipad-pro",
  "ipad-pro-13-inch-m5": "ipad-pro",
  "ipad-pro-11-inch-m5": "ipad-pro",
  "ipad-air-11-inch-m4": "ipad-air",
  "ipad-air-13-inch-m4": "ipad-air",
  "ipad-air-11-inch-m3": "ipad-air",
  "ipad-air-13-inch-m3": "ipad-air",
  "ipad": "ipad-a16",
  "ipad-11": "ipad-a16",
  "ipad-mini": "ipad-mini-a17-pro",
  // iPhone aliases
  "iphone-18-pro-max": "iphone-18-pro",
  "iphone-17-pro": "iphone-18-pro",
  "iphone-17-pro-max": "iphone-18-pro",
  "iphone-17e": "iphone-16e",
  "iphone-16-plus": "iphone-16",
  // Watch aliases
  "apple-watch-ultra-2": "apple-watch-ultra-4",
  "apple-watch-ultra-3": "apple-watch-ultra-4",
  "apple-watch-series-10": "apple-watch-series-12",
  "apple-watch-series-11": "apple-watch-series-12",
  "apple-watch-se": "apple-watch-se-3",
  // AirPods aliases
  "airpods-pro-2": "airpods-pro-3",
  "airpods-4": "airpods-5",
  "airpods-4-anc": "airpods-5",
  "airpods-max": "airpods-max-2",
  // Accessories aliases
  "apple-magsafe-charger": "charging-and-power",
};

export function resolveStorySlug(slug: string): string {
  const normalized = slug.trim().toLowerCase();
  if (editorialStories[normalized]) return normalized;
  if (STORY_SLUG_ALIASES[normalized]) return STORY_SLUG_ALIASES[normalized];
  return normalized;
}

export function ProductStoryPage({
  family,
  forcedSlug,
}: {
  family: ProductFamilyKey | "custom";
  forcedSlug?: string;
}) {
  const params = useParams();
  const slug = forcedSlug || params.slug || "";
  const resolvedSlug = resolveStorySlug(slug);
  const previewActive = isPreviewMode();
  const [published, setPublished] = useState<LearnMoreContent | null>(() => {
    const direct =
      getPublishedLearnMoreSync(slug) ||
      (slug !== resolvedSlug ? getPublishedLearnMoreSync(resolvedSlug) : null);
    if (direct) return direct;
    if (previewActive) {
      return (
        getCustomLearnMoreRegistryEntries().find(
          (c) => c.story.slug === slug || c.story.slug === resolvedSlug
        ) || null
      );
    }
    return null;
  });
  const [isResolving, setIsResolving] = useState<boolean>(() => !published);

  useEffect(() => {
    let active = true;
    const fallbackTimer =
      typeof window !== "undefined"
        ? window.setTimeout(() => {
            if (active) setIsResolving(false);
          }, 3500)
        : null;
    const fetchLatest = (force = false) => {
      const loader = previewActive
        ? fetchDraftLearnMore(slug)
            .catch(() => null)
            .then((draft) => draft ?? fetchPublishedLearnMore(slug, force))
        : fetchPublishedLearnMore(slug, force);

      void loader
        .then((direct) =>
          direct ??
          (slug !== resolvedSlug ? fetchPublishedLearnMore(resolvedSlug, force) : null)
        )
        .catch(() => null)
        .then((content) => {
          if (!active) return;
          if (content) {
            setPublished(content);
          }
          if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
          setIsResolving(false);
        });
    };
    fetchLatest(false);

    const unsubscribe = subscribeToPublishedUpdates((msg) => {
      if (msg.type === "learn-more" && (!msg.id || msg.id === slug || msg.id === resolvedSlug)) {
        fetchLatest(true);
      }
    });

    let lastVisibleRefresh = Date.now();
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible" || previewActive) return;
      if (Date.now() - lastVisibleRefresh < 3000) return;
      lastVisibleRefresh = Date.now();
      fetchLatest(true);
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibilityChange);
    }

    return () => {
      active = false;
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      unsubscribe();
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      }
    };
  }, [slug, resolvedSlug, previewActive]);

  if (isResolving && !published) {
    return (
      <div className="minimal-editorial-story minimal-editorial-skeleton">
        <SEO title="Buy & Sell GH" description="Explore original Apple products with Buy & Sell GH." />
        <section className="minimal-editorial-hero is-dark" style={{ minHeight: "75vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          <div className="home-ref-hero-skeleton" style={{ width: "90%", maxWidth: "980px", minHeight: "420px", borderRadius: "24px", background: "rgba(255, 255, 255, 0.04)" }} />
        </section>
      </div>
    );
  }

  const editorialStory = editorialStories[resolvedSlug] || editorialStories[slug];
  const matchesPublished =
    published &&
    (published.story.slug === slug || published.story.slug === resolvedSlug);

  if (matchesPublished && published.kind === "editorial") {
    const mergedContent = mergeLearnMoreWithBundled(published, resolvedSlug);
    const mergedStory =
      mergedContent.kind === "editorial" ? mergedContent.story : published.story;

    return (
      <MinimalEditorialProductStory
        story={mergedStory}
        sections={published.sections}
      />
    );
  }

  if (editorialStory) {
    return (
      <MinimalEditorialProductStory
        story={editorialStory}
      />
    );
  }

  if (family === "custom") {
    if (matchesPublished && published.kind === "catalog") {
      return (
        <CatalogProductStory
          family={published.story.family}
          slug={published.story.slug}
          published={published}
        />
      );
    }
    return (
      <section className="experience-not-found">
        <p>Buy &amp; Sell GH Campaign</p>
        <h1>Campaign story not found.</h1>
        <span>
          This Learn More campaign page is being prepared. Explore our current catalog and offers in the Store.
        </span>
        <Link className="experience-button experience-button-primary" to="/store">
          Browse Store
        </Link>
      </section>
    );
  }

  return (
    <CatalogProductStory
      family={family}
      slug={resolvedSlug || slug}
      published={matchesPublished ? published : null}
    />
  );
}

export function CatalogProductStory({ family, slug, published }: { family: ProductFamilyKey; slug: string; published: LearnMoreContent | null }) {
  const { activeProducts, loading } = useProductCatalog();
  const configuredStory = getProductStory(family, slug);
  const product = activeProducts.find((item) => item.slug === slug && familyMatchesProduct(item, family));
  const story = useMemo(() => {
    const current = configuredStory ?? (product ? storyFromProduct(product, family) : undefined);
    return published?.kind === "catalog" && current
      ? refreshBundledStoryAssets(published.story, current)
      : published?.kind === "catalog" ? published.story : current;
  }, [configuredStory, family, product, published]);
  const sections = published?.sections || [];
  const catalogSlots = ["after-hero", "after-intro", "after-highlights", "after-film", "after-design", "after-colors", "end"];
  const containerRef = useRef<HTMLDivElement>(null);
  useCinematicScrollAnimation(containerRef);
  const [filmOpen, setFilmOpen] = useState(false);
  const railRef = useRef<HTMLDivElement>(null);

  const scrollRail = (direction: "left" | "right") => {
    if (!railRef.current) return;
    const scrollAmount = Math.min(railRef.current.clientWidth * 0.8, 480);
    railRef.current.scrollBy({
      left: direction === "left" ? -scrollAmount : scrollAmount,
      behavior: "smooth",
    });
  };

  if (loading && !story) {
    return <section className="experience-loading" role="status">Loading the product experience...</section>;
  }

  if (!story) {
    return (
      <section className="experience-not-found">
        <p>{productFamilies[family].label}</p>
        <h1>Product story not found.</h1>
        <span>The campaign may have moved, but the current Store lineup is still available.</span>
        <Link className="experience-button experience-button-primary" to={productFamilies[family].path}>Explore {productFamilies[family].label}</Link>
      </section>
    );
  }

  if (published?.isEmptyPage) {
    if (!sections.length) {
      return (
        <section className="experience-not-found">
          <p>{productFamilies[family].label}</p>
          <h1>{story.name}</h1>
          <span>This product's Learn More story is being prepared. Current Store inventory is available now.</span>
          <Link className="experience-button experience-button-primary" to={story.buyPath}>Buy {story.name}</Link>
        </section>
      );
    }
    return (
      <div className={`product-story-page product-story-${story.theme} product-story-${family}`} ref={containerRef}>
        <SEO title={`${story.name} | Overview`} description={`Explore the ${story.name} product story and current Buy & Sell GH availability.`} />
        <LearnMoreSections sections={sections} />
      </div>
    );
  }

  return (
    <div className={`product-story-page product-story-${story.theme} product-story-${family}`} ref={containerRef}>
      <SEO title={`${story.name} | Overview`} description={`${story.tagline} Explore the ${story.name} product story and current Buy & Sell GH availability.`} />

      <section className="story-hero" id="overview">
        <div className="story-hero-copy">
          <p>{story.eyebrow}</p>
          <h1>{story.name}</h1>
          <span>{story.tagline}</span>
          {story.campaignStatus && <small className="story-campaign-status">{story.campaignStatus}</small>}
          <div className="experience-actions">
            <Link className="experience-button experience-button-primary" to={story.buyPath}>
              Buy
            </Link>
            {story.media.type === "video" && (
              <button className="experience-button experience-button-secondary" type="button" onClick={() => setFilmOpen(true)}>
                Watch the film
              </button>
            )}
          </div>
        </div>
        <StoryMedia
          media={story.media}
          priority
          presentation={published?.heroPresentation}
        />
      </section>
      <LearnMoreSections sections={sectionsAt(sections, "after-hero")} />

      <section className={`story-introduction ${story.slug === "iphone-18-pro" ? "story-introduction-iphone-18-pro" : ""}`}>
        <p>Overview</p>
        {story.introductionLead ? (
          <h2 className="story-intro-statement">
            <span className="story-intro-lead">{story.introductionLead}</span>
            <span className="story-intro-sub">{story.introductionSub}</span>
          </h2>
        ) : (
          <h2>{story.introduction}</h2>
        )}
      </section>
      <LearnMoreSections sections={sectionsAt(sections, "after-intro")} />

      <section className="story-highlights" id="highlights">
        <div className="story-highlights-header">
          <div className="experience-heading">
            <p>Get the highlights</p>
            <h2>A closer look at what matters.</h2>
          </div>
          <div className="story-rail-controls" aria-label="Highlight rail controls">
            <button
              type="button"
              className="story-rail-arrow story-rail-prev"
              onClick={() => scrollRail("left")}
              aria-label="Previous highlights"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              className="story-rail-arrow story-rail-next"
              onClick={() => scrollRail("right")}
              aria-label="Next highlights"
            >
              <ChevronRight size={20} />
            </button>
          </div>
        </div>
        <div className="story-highlight-rail" ref={railRef} tabIndex={0} aria-label={`${story.name} highlights`}>
          {story.highlights.map((highlight, index) => (
            <article className={`story-highlight story-highlight-${highlight.tone}${highlight.media ? " story-highlight-has-media" : ""}`} id={highlightAnchor(highlight.label)} key={highlight.title}>
              <div className="story-highlight-copy">
                <div className="story-highlight-meta">
                  <p className="story-highlight-label">{highlight.label}</p>
                  <span className="story-highlight-index">{String(index + 1).padStart(2, "0")}</span>
                </div>
                <h3>{highlight.title}</h3>
                {highlight.description && <strong>{highlight.description}</strong>}
              </div>
              {highlight.media && (
                <div className="story-highlight-visual">
                  <img src={highlight.media.src} alt={highlight.media.alt} loading="lazy" decoding="async" style={highlight.media.position ? { objectPosition: highlight.media.position } : undefined} />
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
      <LearnMoreSections sections={sectionsAt(sections, "after-highlights")} />

      {story.media.type === "video" && (
        <section className="story-film-section" id="film">
          <div>
            <p>Product film</p>
            <h2>See it in action.</h2>
            <span>Watch the cinematic product overview with custom playback controls.</span>
            <button className="experience-button experience-button-light" type="button" onClick={() => setFilmOpen(true)}><Play size={17} fill="currentColor" /> Watch the film</button>
          </div>
          <button className="story-film-poster" type="button" aria-label={`Play ${story.name} product film`} onClick={() => setFilmOpen(true)}>
            <video muted playsInline preload="metadata" aria-hidden="true" onLoadedMetadata={seekToCleanProductFrame}><CinematicSources src={story.media.src} /></video>
            <span className="experience-source-mask" aria-hidden="true" />
            <span className="story-film-play"><Play size={24} fill="currentColor" /></span>
          </button>
        </section>
      )}
      <LearnMoreSections sections={sectionsAt(sections, "after-film")} />

      <section className={`story-design ${story.designMedia ? "story-design-cinematic" : ""}`} id="design">
        <div className="story-design-copy">
          <p>Design</p>
          <h2>{story.designTitle}</h2>
          <span>{story.designCopy}</span>
        </div>
        <div className="story-design-media">
          {story.designMedia
            ? <img src={story.designMedia.src} alt={story.designMedia.alt} loading="lazy" decoding="async" />
            : story.media.type === "image"
            ? <img src={story.media.src} alt={story.media.alt} loading="lazy" decoding="async" />
            : <><StoryDesignFrame src={story.media.src} label={story.media.alt} /><span className="experience-source-mask" aria-hidden="true" /></>}
        </div>
      </section>
      <LearnMoreSections sections={sectionsAt(sections, "after-design")} />

      {story.colorStory && (
        <section className="story-color-section" id="colors">
          <div className="story-color-copy">
            <p>Colors</p>
            <h2>{story.colorStory.title}</h2>
            <span>{story.colorStory.copy}</span>
          </div>
          <img src={story.colorStory.media.src} alt={story.colorStory.media.alt} loading="lazy" decoding="async" />
        </section>
      )}
      <LearnMoreSections sections={sectionsAt(sections, "after-colors")} />

      <section className="story-details" id="tech-specs">
        <div className="experience-heading">
          <p>Tech specs</p>
          <h2>Details, without the guesswork.</h2>
          <span>Key specifications and features confirmed for Store availability.</span>
        </div>
        <div className="story-detail-groups">
          {story.detailGroups.map((group) => (
            <article key={group.title}>
              <h3>{group.title}</h3>
              <ul>{group.items.map((item) => <li key={item}><Check size={17} aria-hidden="true" /> {item}</li>)}</ul>
            </article>
          ))}
        </div>
      </section>

      <LearnMoreSections sections={sectionsAt(sections, "end", catalogSlots)} />

      <section className="story-final-cta" aria-labelledby="story-final-cta-title">
        <p className="story-final-eyebrow">{story.name}</p>
        <h2 id="story-final-cta-title">{story.finalCtaHeadline ?? (story.tagline.includes(".") ? story.tagline.split(".")[0] + "." : story.tagline)}</h2>
        <div className="experience-actions">
          <Link className="experience-button experience-button-primary" to={story.buyPath}>
            Buy
          </Link>
        </div>
      </section>

      {filmOpen && story.media.type === "video" && <FilmModal name={story.name} src={story.media.src} onClose={() => setFilmOpen(false)} />}
    </div>
  );
}

function StoryLocalNav({ story }: { story: ProductStoryDefinition }) {
  const sectionLinks = [
    ["#overview", "Overview"],
    ["#highlights", "Highlights"],
    ["#design", "Design"],
    ...(story.family === "iphone" && story.slug === "iphone-18-pro" ? [["#cameras", "Cameras"], ["#performance", "Performance"]] : []),
    ...(story.colorStory ? [["#colors", "Colors"]] : []),
    ["#tech-specs", "Tech Specs"],
  ];
  return (
    <nav className="product-local-nav" aria-label={`${story.name} product navigation`}>
      <Link className="product-local-title" to={`/${story.family}/${story.slug}`}>{story.name}</Link>
      <div className="product-local-links">
        {sectionLinks.map(([href, label]) => <a href={href} key={href}>{label}</a>)}
        <Link className="product-local-buy" to={story.buyPath}>
          Buy
        </Link>
      </div>
      <details className="product-local-mobile-menu">
        <summary>Sections <ChevronDown size={15} aria-hidden="true" /></summary>
        <div>
          {sectionLinks.map(([href, label]) => (
            <a
              href={href}
              key={href}
              onClick={(event) => event.currentTarget.closest("details")?.removeAttribute("open")}
            >
              {label}
            </a>
          ))}
        </div>
      </details>
    </nav>
  );
}

function StoryMedia({
  media,
  priority = false,
  presentation,
}: {
  media: ProductStoryDefinition["media"];
  priority?: boolean;
  presentation?: ImagePresentationConfig;
}) {
  const isMobile = useIsMobileViewport();
  const effectiveRaw =
    media.type === "image" ? resolveEffectiveImageUrl(media.src, presentation) : "";
  const { resolvedUrl } = useResolvedMediaUrl(effectiveRaw);
  if (media.type === "image") {
    const frameStyle = resolveImageFrameStyle(presentation, {
      isMobile,
      clearContainerTintOnInherit: true,
    });
    const imgStyle = resolveImagePresentationStyle(presentation, {
      isMobile,
      defaultFit: media.fit === "cover" ? "cover" : "contain",
      defaultPosition: media.position,
      sectionBackground: "#000000",
      baseStyle: { objectFit: media.fit, objectPosition: media.position },
    });
    return (
      <div
        className="story-hero-media story-hero-image"
        data-image-frame-bg={frameStyle ? "custom" : undefined}
        style={frameStyle}
      >
        <img
          src={resolvedUrl || effectiveRaw}
          alt={media.alt}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined}
          decoding="async"
          style={imgStyle}
        />
      </div>
    );
  }
  return <StoryHeroVideo media={media} />;
}

function StoryHeroVideo({ media }: { media: ProductStoryDefinition["media"] }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(true);
  const toggle = useCinematicPlayback(videoRef, playing, setPlaying, true);

  return (
    <div className="story-hero-media story-hero-video">
      <video ref={videoRef} autoPlay muted playsInline preload="metadata" aria-label={media.alt}>
        <CinematicSources src={media.src} />
      </video>
      <span className="story-video-mask" aria-hidden="true" />
      <button className="story-video-control" type="button" aria-label={playing ? "Pause product film" : "Play product film"} onClick={toggle}>
        {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
      </button>
    </div>
  );
}

function StoryDesignFrame({ src, label }: { src: string; label: string }) {
  return <video muted playsInline preload="metadata" aria-label={label} onLoadedMetadata={seekToCleanProductFrame}><CinematicSources src={src} /></video>;
}

function FilmModal({ name, src, onClose }: { name: string; src: string; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(true);
  const toggle = useCinematicPlayback(videoRef, playing, setPlaying, false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  return (
    <div className="film-modal" role="dialog" aria-modal="true" aria-label={`${name} product film`}>
      <button className="film-modal-backdrop" type="button" aria-label="Close product film" onClick={onClose} />
      <div className="film-modal-player">
        <video ref={videoRef} autoPlay muted playsInline preload="metadata"><CinematicSources src={src} /></video>
        <span className="experience-source-mask film-source-mask" aria-hidden="true" />
        <div className="film-modal-controls">
          <button type="button" onClick={toggle}>{playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}<span>{playing ? "Pause" : "Play"}</span></button>
          <button type="button" onClick={onClose}><X size={20} /><span>Close</span></button>
        </div>
      </div>
    </div>
  );
}

function useCinematicPlayback(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  playing: boolean,
  setPlaying: (value: boolean) => void,
  observeVisibility: boolean,
) {
  const manuallyPaused = useRef(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let loopStart = 0.08;
    let holdAt = 1.15;
    let loopEnd = 2.88;
    let playbackRate = 0.72;
    let reducedMotionFrame = holdAt;
    let holdTimer = 0;
    let resetTimer = 0;
    let revealTimer = 0;
    let timelineFrame = 0;
    let isHolding = false;
    let isResetting = false;
    let hasHeld = false;
    let isVisible = true;

    const isIphone18 = () => video.currentSrc.includes("iphone-18-pro");

    const syncSourceTiming = () => {
      if (!isIphone18()) return;
      const portraitFilm = video.currentSrc.includes("iphone-18-pro-mobile.webm");
      loopStart = portraitFilm ? 0.02 : 0.08;
      holdAt = 1.15;
      // The portrait film is authored to 8.1s; streamed WebM duration starts provisionally near zero.
      loopEnd = portraitFilm ? 7.35 : 2.88;
      playbackRate = portraitFilm ? 1 : 0.72;
      reducedMotionFrame = portraitFilm ? holdAt : 1.15;
    };

    const canPlay = () => !motionQuery.matches && !manuallyPaused.current && !document.hidden && isVisible && !isHolding && !isResetting;
    const playWhenReady = () => {
      if (!canPlay()) return;
      video.playbackRate = isIphone18() ? playbackRate : 1;
      void video.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    };
    const initialize = () => {
      if (!isIphone18()) {
        video.loop = true;
        video.playbackRate = 1;
        if (motionQuery.matches) {
          video.pause();
          setPlaying(false);
        } else {
          playWhenReady();
        }
        return;
      }
      syncSourceTiming();
      video.loop = false;
      window.clearTimeout(holdTimer);
      window.clearTimeout(resetTimer);
      window.clearTimeout(revealTimer);
      manuallyPaused.current = false;
      isHolding = false;
      isResetting = false;
      hasHeld = false;
      video.classList.remove("is-loop-resetting");
      video.playbackRate = playbackRate;
      video.currentTime = motionQuery.matches ? reducedMotionFrame : loopStart;
      if (motionQuery.matches) {
        video.pause();
        setPlaying(false);
      } else {
        playWhenReady();
      }
    };
    const holdProductFrame = () => {
      if (!isIphone18() || motionQuery.matches || hasHeld || isHolding || isResetting || video.currentTime < holdAt || video.currentTime >= loopEnd) return;
      hasHeld = true;
      isHolding = true;
      video.pause();
      holdTimer = window.setTimeout(() => {
        isHolding = false;
        playWhenReady();
      }, 3000);
    };
    const restartSequence = () => {
      if (!isIphone18() || motionQuery.matches || isResetting || (!video.ended && video.currentTime < loopEnd)) return;
      isResetting = true;
      isHolding = false;
      window.clearTimeout(holdTimer);
      video.pause();
      video.classList.add("is-loop-resetting");
      resetTimer = window.setTimeout(() => {
        const reveal = () => {
          window.clearTimeout(revealTimer);
          isResetting = false;
          hasHeld = false;
          video.classList.remove("is-loop-resetting");
          playWhenReady();
        };
        video.addEventListener("seeked", reveal, { once: true });
        video.currentTime = loopStart;
        revealTimer = window.setTimeout(reveal, 280);
      }, 240);
    };
    const monitorTimeline = () => {
      if (isIphone18() && !motionQuery.matches && !isResetting && !manuallyPaused.current) {
        if (!isHolding && (video.ended || video.currentTime >= loopEnd)) restartSequence();
        else holdProductFrame();
      }
      timelineFrame = window.requestAnimationFrame(monitorTimeline);
    };
    const syncVisibility = () => {
      if (document.hidden) video.pause();
      else playWhenReady();
    };
    const observer = observeVisibility && "IntersectionObserver" in window
      ? new IntersectionObserver(([entry]) => {
        isVisible = entry.isIntersecting && entry.intersectionRatio > 0.08;
        if (isVisible) playWhenReady();
        else video.pause();
      }, { threshold: [0, 0.08, 0.35] })
      : undefined;

    if (video.readyState >= 1) initialize();
    video.addEventListener("loadedmetadata", initialize);
    motionQuery.addEventListener("change", initialize);
    document.addEventListener("visibilitychange", syncVisibility);
    observer?.observe(video);
    timelineFrame = window.requestAnimationFrame(monitorTimeline);
    return () => {
      window.clearTimeout(holdTimer);
      window.clearTimeout(resetTimer);
      window.clearTimeout(revealTimer);
      window.cancelAnimationFrame(timelineFrame);
      observer?.disconnect();
      video.removeEventListener("loadedmetadata", initialize);
      motionQuery.removeEventListener("change", initialize);
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, [observeVisibility, setPlaying, videoRef]);

  return () => {
    const video = videoRef.current;
    if (!video) return;
    if (playing) {
      manuallyPaused.current = true;
      video.pause();
      setPlaying(false);
      return;
    }
    manuallyPaused.current = false;
    video.playbackRate = video.currentSrc.includes("iphone-18-pro.mp4") ? 0.72 : 1;
    void video.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  };
}

export function storyFromProduct(product: Product, family: ProductFamilyKey): ProductStoryDefinition {
  const image = resolveProductImage(product);
  const specifications = product.specifications ?? product.specs ?? [];
  const highlights = specifications.slice(0, 3).map((item, index) => {
    const separator = item.indexOf(":");
    return {
      label: separator > 0 ? item.slice(0, separator) : index === 0 ? "At a glance" : `Detail ${index + 1}`,
      title: separator > 0 ? item.slice(separator + 1).trim() : item,
      description: "",
      tone: (["light", "blue", "ink"] as const)[index % 3],
    };
  });

  if (!highlights.length) {
    highlights.push({ label: "Catalogue", title: "Clear product details.", description: product.description, tone: "light" });
  }

  return {
    family,
    slug: product.slug,
    name: product.name,
    eyebrow: product.generation || product.subcategory || product.category,
    tagline: specifications.slice(0, 2).join(" | ") || product.shortDescription || product.description,
    introduction: `A closer look at ${product.name}.`,
    media: {
      type: "image",
      src: image?.src ?? productFamilies[family].heroMedia,
      alt: image?.alt ?? productFamilies[family].heroAlt,
    },
    theme: family === "mac" || family === "watch" ? "ink" : family === "ipad" ? "blue" : "light",
    buyPath: productBuyPath(family, product.slug),
    highlights,
    designTitle: `${product.name}, up close.`,
    designCopy: "Review the real listing photography and stored product information before choosing a configuration.",
    finalCtaHeadline: product.name,
    detailGroups: [
      { title: "Configuration", items: [`Storage / option: ${product.storage.join(", ") || "Confirm with team"}`, `Colours: ${product.colors.join(", ") || "Confirm with team"}`, `Condition: ${product.condition}`] },
      { title: "Specifications", items: specifications.length ? specifications : ["Detailed specifications are confirmed before payment."] },
      { title: "Support", items: [product.warranty || product.warrantyInfo || "Warranty details are confirmed for the selected unit.", product.deliveryInfo || product.deliveryNote || "Pickup and delivery details are confirmed with the team."] },
    ],
  };
}

function highlightAnchor(label: string) {
  if (label.toLowerCase() === "camera") return "cameras";
  if (label.toLowerCase() === "performance") return "performance";
  return undefined;
}

function seekToCleanProductFrame(event: React.SyntheticEvent<HTMLVideoElement>) {
  const video = event.currentTarget;
  video.pause();
  video.currentTime = video.currentSrc.includes("iphone-18-pro-mobile.webm") ? 2.35 : 1.15;
}

function CinematicSources({ src }: { src: string }) {
  const isIphone18Film = src.includes("iphone-18-pro.mp4");
  return (
    <>
      {isIphone18Film && <source media="(max-width: 640px)" src="/videos/homepage/iphone-18-pro-mobile.webm" type="video/webm" />}
      <source src={src} type="video/mp4" />
    </>
  );
}
