import { useEffect, useRef, useState } from "react";
import { ArrowRight, Braces, Cpu, Sparkles, Workflow, Zap } from "lucide-react";
import { Link } from "react-router-dom";
import { SEO } from "../components/SEO";
import { editorialStories } from "../catalog/editorialStories";
import { fetchPublishedLearnMore, getPublishedLearnMoreSync, mergeLearnMoreWithBundled, sectionsAt, type LearnMoreContent } from "../cms/learnMoreRepository";
import {
  resolveEffectiveImageUrl,
  resolveImageFrameStyle,
  resolveImagePresentationStyle,
} from "../cms/imagePresentation";
import { useResolvedMediaUrl } from "../cms/localMediaStore";
import { MinimalEditorialProductStory } from "../components/MinimalEditorialProductStory";
import { LearnMoreSections } from "../components/LearnMoreSections";
import { macStudioStory, type MacStudioPanel } from "../data/macStudioStory";
import { newMacLaunches } from "../data/newMacLaunches";
import type { NewMacLaunchKey } from "../data/newMacLaunches";
import { subscribeToPublishedUpdates } from "../utils/imageVersioning";

const panelIcons = { zap: Zap, cpu: Cpu, sparkles: Sparkles, braces: Braces, workflow: Workflow };

export function MacLaunchPage({ product, preview }: { product: NewMacLaunchKey; preview?: LearnMoreContent }) {
  const [published, setPublished] = useState<LearnMoreContent | null>(() =>
    preview || getPublishedLearnMoreSync(product)
  );
  const [isResolving, setIsResolving] = useState<boolean>(() => !preview && !published);

  useEffect(() => {
    if (preview) return;
    let active = true;
    const fallbackTimer =
      typeof window !== "undefined"
        ? window.setTimeout(() => {
            if (active) setIsResolving(false);
          }, 3500)
        : null;
    const fetchLatest = (force = false) => {
      void fetchPublishedLearnMore(product, force).catch(() => null).then((content) => {
        if (!active) return;
        if (content) setPublished(content);
        if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
        setIsResolving(false);
      });
    };
    fetchLatest(false);

    const unsubscribe = subscribeToPublishedUpdates((msg) => {
      if (msg.type === "learn-more" && (!msg.id || msg.id === product)) {
        fetchLatest(true);
      }
    });

    return () => {
      active = false;
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      unsubscribe();
    };
  }, [product, preview]);

  const content = preview || published;
  const launch = newMacLaunches[product];
  const macStudioMerged =
    content?.kind === "mac-studio"
      ? mergeLearnMoreWithBundled(content, "mac-studio")
      : null;
  const macStudioResolvedStory =
    macStudioMerged?.kind === "mac-studio" ? macStudioMerged.story : macStudioStory;
  const { resolvedUrl: resolvedHeroSrc } = useResolvedMediaUrl(macStudioResolvedStory.image.src);
  const { resolvedUrl: resolvedMobileSrc } = useResolvedMediaUrl(macStudioResolvedStory.image.mobileSrc);

  if (isResolving && !content) {
    return (
      <main className="mac-story-page mac-story-skeleton" style={{ minHeight: "80vh", background: "#000" }}>
        <SEO title="Mac | Buy & Sell GH" description="Explore Apple Silicon Macs with Buy & Sell GH." />
        <section className="mac-story-hero" style={{ minHeight: "70vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ width: "90%", maxWidth: "980px", minHeight: "380px", borderRadius: "24px", background: "rgba(255, 255, 255, 0.04)" }} />
        </section>
      </main>
    );
  }
  if (product === "mac-mini") {
    const current = editorialStories["mac-mini"];
    const merged =
      content?.kind === "editorial" ? mergeLearnMoreWithBundled(content, "mac-mini") : null;
    return (
      <MinimalEditorialProductStory
        story={merged?.kind === "editorial" ? merged.story : current}
        sections={content?.sections}
      />
    );
  }

  const story = macStudioResolvedStory;
  const sections = story.panels.filter((section) => section.enabled !== false);
  const macStudioSlots = ["after-hero", "after-panels", "after-film", "end"];

  return (
    <>
      <SEO title={`${story.name} ${story.chips} Pre-Order`} description={`Explore the new ${story.name} with ${story.chips}, then prepare a pre-order request with Buy & Sell GH.`} />
      <main className={`mac-story-page mac-story-${launch.theme}`}>
        <section className="mac-story-hero" aria-labelledby="mac-story-title">
          <div className="mac-story-hero-copy">
            <p className="store-eyebrow">{story.eyebrow}</p>
            <h1 id="mac-story-title">{story.name}</h1>
            <p>{story.chips}</p>
            <span>{story.availability}</span>
            <div className="store-actions">
              <Link className="store-button store-button-primary" to={story.preorderTo}>{story.preorderLabel}</Link>
              <Link className="store-button store-button-secondary" to={story.exploreTo}>{story.exploreLabel}</Link>
            </div>
          </div>
          <picture>{(resolvedMobileSrc || story.image.mobileSrc) && <source media="(max-width: 600px)" srcSet={resolvedMobileSrc || story.image.mobileSrc} />}
            <img src={resolvedHeroSrc || story.image.src} alt={story.image.alt} fetchPriority="high" decoding="async"
              style={{ objectFit: story.image.fit, objectPosition: story.image.position }} /></picture>
        </section>
        <LearnMoreSections sections={sectionsAt(content?.sections || [], "after-hero")} />

        <div className="mac-story-grid">
          {sections.map((section) => <MacStoryPanel section={section} key={section.id} />)}
        </div>

        <LearnMoreSections sections={sectionsAt(content?.sections || [], "after-panels")} />
        <LearnMoreSections sections={sectionsAt(content?.sections || [], "after-film")} />
        <LearnMoreSections sections={sectionsAt(content?.sections || [], "end", macStudioSlots)} />

        <section className="mac-story-preorder" aria-labelledby="mac-story-preorder-title">
          <p className="store-eyebrow">{story.conclusion.eyebrow}</p>
          <h2 id="mac-story-preorder-title">{story.conclusion.title}</h2>
          <p>{story.conclusion.body}</p>
          <Link className="store-button store-button-primary" to={story.conclusion.buttonTo}>{story.conclusion.buttonLabel} <ArrowRight size={17} /></Link>
        </section>
      </main>
    </>
  );
}

function MacStoryPanel({ section }: { section: MacStudioPanel }) {
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    if (!window.IntersectionObserver) {
      panel.classList.add("is-visible");
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      panel.classList.add("is-visible");
      observer.disconnect();
    }, { threshold: 0.16 });
    observer.observe(panel);
    return () => observer.disconnect();
  }, []);

  const Icon = panelIcons[section.icon] || Zap;
  const effectiveRaw = section.image?.src
    ? resolveEffectiveImageUrl(section.image.src, section.image.imagePresentation)
    : "";
  const { resolvedUrl: resolvedPanelImg } = useResolvedMediaUrl(effectiveRaw);
  const panelImgSrc = resolvedPanelImg || effectiveRaw;
  const panelBg =
    section.tone === "dark"
      ? "#0d0d0f"
      : section.tone === "blue"
      ? "#11131c"
      : section.tone === "gold"
      ? "#fff8e7"
      : "#f5f5f7";
  const panelImgStyle = section.image
    ? resolveImagePresentationStyle(section.image.imagePresentation, {
        defaultFit: section.image.fit || "contain",
        defaultPosition: section.image.position || "center",
        sectionBackground: panelBg,
        baseStyle: {
          objectFit: section.image.fit || "contain",
          objectPosition: section.image.position || "center",
        },
      })
    : undefined;
  const panelFrameStyle = resolveImageFrameStyle(section.image?.imagePresentation, {
    clearContainerTintOnInherit: true,
  });

  return (
    <article ref={panelRef} className={`mac-story-panel mac-story-panel-${section.tone ?? "light"}`}>
      <div className="mac-story-panel-copy">
        <Icon size={30} aria-hidden="true" />
        <p className="store-eyebrow">{section.eyebrow}</p>
        <h2>{section.title}</h2>
        <p>{section.description}</p>
        <ul>{section.facts.map((fact) => <li key={fact}>{fact}</li>)}</ul>
      </div>
      {panelImgSrc ? (
        <div
          className={`mac-story-panel-media ${section.image?.fit === "cover" ? "is-cover" : "is-contain"}`}
          style={panelFrameStyle}
        >
          <img
            src={panelImgSrc}
            alt={section.image?.alt || section.title}
            loading="lazy"
            decoding="async"
            style={panelImgStyle}
          />
        </div>
      ) : null}
    </article>
  );
}
