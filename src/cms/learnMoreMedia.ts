import type { EditorialTone } from "../catalog/editorialStories";
import type { LearnMoreContent } from "./learnMoreRepository";
import type { ImagePresentationConfig } from "./types";

export interface LearnMoreMediaTarget {
  sectionId?: string;
  field: string;
  itemIndex?: number;
  highlightIndex?: number;
  chapterIndex?: number;
  panelIndex?: number;
  finishIndex?: number;
  tabIndex?: number;
  columnIndex?: number;
  curatedIndex?: number;
  sizeKey?: string;
  galleryAppend?: boolean;
  galleryIndex?: number;
}

export interface LearnMoreImageSlot {
  id: string;
  sectionGroup:
    | "Hero"
    | "Highlights Carousel"
    | "Finish & Product Gallery"
    | "Cinematic Video"
    | "Feature Tabs"
    | "Editorial Chapter"
    | "Comparison Table"
    | "Curated Shelf"
    | "Custom Section"
    | "Final Banner"
    | "Design & Finishes";
  sectionTitle: string;
  roleLabel: string;
  url: string;
  mobileUrl?: string;
  alt: string;
  enabled: boolean;
  outlineKey: string;
  sectionBackground?: string;
  target: LearnMoreMediaTarget;
  mobileTarget?: LearnMoreMediaTarget;
}

function toneToBackgroundHex(tone?: EditorialTone | string): string {
  switch (tone) {
    case "ink":
    case "dark":
      return "#000000";
    case "plum":
      return "#392b38";
    case "blue":
      return "#dceaf0";
    case "sage":
      return "#e0e9e6";
    case "soft-gray":
      return "#f5f5f7";
    case "white":
    case "light":
    default:
      return "#ffffff";
  }
}

export function validateLearnMoreMediaUrl(raw?: string | null): { valid: boolean; reason?: string } {
  const trimmed = (raw || "").trim();
  if (!trimmed) return { valid: true };
  if (trimmed.startsWith("blob:")) {
    return {
      valid: false,
      reason: "Temporary browser blob URLs cannot be published. Upload the file or pick an image from Media Library.",
    };
  }
  if (trimmed.startsWith("local-media://")) {
    return { valid: true };
  }
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return { valid: true };
  }
  if (trimmed.startsWith("/") && !/\s/.test(trimmed)) {
    return { valid: true };
  }
  return {
    valid: false,
    reason:
      "Invalid image URL. Use an uploaded file, a Media Library asset, a root-relative path (/products/...), or a full https:// URL without spaces.",
  };
}

export function getLearnMoreTargetSectionBackground(
  content: LearnMoreContent | null,
  target: LearnMoreMediaTarget
): string {
  if (!content) return "#ffffff";

  if (!target.sectionId) {
    if (
      target.field === "heroImage" ||
      target.field === "heroMobileImage" ||
      target.field === "heroPoster"
    ) {
      if (content.kind === "editorial") {
        return (
          content.story.backgroundGradient ||
          content.story.backgroundColor ||
          (content.story.heroTone === "ink"
            ? "#050505"
            : content.story.heroTone === "plum"
            ? "#392b38"
            : "#f5f5f7")
        );
      }
      if (content.kind === "catalog") {
        return content.story.theme === "ink" ? "#000000" : "#f5f5f7";
      }
      return "#000000";
    }

    if (content.kind === "mac-studio" && target.field === "macStudioPanelImage" && typeof target.panelIndex === "number") {
      const panel = content.story.panels?.[target.panelIndex];
      return toneToBackgroundHex(panel?.tone || "light");
    }

    if (content.kind === "editorial") {
      if (
        (target.field === "highlightImage" || target.field === "highlightMobileImage") &&
        typeof target.highlightIndex === "number"
      ) {
        const hl = content.story.highlights?.[target.highlightIndex];
        return toneToBackgroundHex(hl?.tone || "light");
      }
      if (
        (target.field === "chapterImage" || target.field === "chapterMobileImage") &&
        typeof target.chapterIndex === "number"
      ) {
        const ch = content.story.chapters?.[target.chapterIndex];
        return toneToBackgroundHex(ch?.tone || (target.chapterIndex % 2 === 0 ? "light" : "ink"));
      }
      if (target.field === "finalImage" || target.field === "finalMobileImage") {
        return "#f5f5f7";
      }
      if (target.field === "videoPoster") {
        return "#000000";
      }
      if (
        target.field === "finishImage" ||
        target.field === "finishGalleryImage" ||
        target.field === "finishGalleryAppend" ||
        target.field === "finishSizeImage"
      ) {
        const tone = content.story.interactive?.finishShowcase?.tone;
        return tone === "ink" || tone === "plum" ? "#111113" : "#ffffff";
      }
      if (target.field === "featureTabImage" || target.field === "featureTabMobileImage") {
        const group = content.story.interactive?.featureTabs;
        const tab = typeof target.tabIndex === "number" ? group?.tabs?.[target.tabIndex] : undefined;
        const dark = group?.tone === "ink" || tab?.tone === "ink";
        return dark ? "#131317" : "#f5f5f7";
      }
      if (target.field === "comparisonImage") {
        return "#ffffff";
      }
      if (target.field === "curatedItemImage") {
        return "#ffffff";
      }
    }

    return "#f5f5f7";
  }

  const section = content.sections.find((s) => s.id === target.sectionId);
  if (!section) return "#ffffff";
  if (section.backgroundGradient) return section.backgroundGradient;
  if (section.backgroundColor === "dark" || section.tone === "dark") return "#000000";
  if (section.backgroundColor === "soft-gray") return "#f5f5f7";
  if (section.backgroundColor === "white") return "#ffffff";
  return section.backgroundColor || "#ffffff";
}

export function getLearnMoreTargetPresentation(
  content: LearnMoreContent | null,
  target: LearnMoreMediaTarget
): ImagePresentationConfig | undefined {
  if (!content) return undefined;

  if (!target.sectionId) {
    if (target.field === "heroImage" || target.field === "heroMobileImage" || target.field === "heroPoster") {
      return content.kind === "editorial" ? content.story.hero?.imagePresentation : content.heroPresentation;
    }
    if (content.kind === "editorial") {
      if (
        (target.field === "highlightImage" || target.field === "highlightMobileImage") &&
        typeof target.highlightIndex === "number"
      ) {
        return content.story.highlights?.[target.highlightIndex]?.image?.imagePresentation;
      }
      if (
        (target.field === "chapterImage" || target.field === "chapterMobileImage") &&
        typeof target.chapterIndex === "number"
      ) {
        return content.story.chapters?.[target.chapterIndex]?.image?.imagePresentation;
      }
      if (target.field === "finalImage" || target.field === "finalMobileImage") {
        return content.story.finalImage?.imagePresentation;
      }
      if (target.field === "finishImage" && typeof target.finishIndex === "number") {
        return content.story.interactive?.finishShowcase?.finishes?.[target.finishIndex]?.imagePresentation;
      }
      if (
        target.field === "finishGalleryImage" &&
        typeof target.finishIndex === "number" &&
        typeof target.galleryIndex === "number"
      ) {
        return content.story.interactive?.finishShowcase?.finishes?.[target.finishIndex]?.gallery?.[
          target.galleryIndex
        ]?.imagePresentation;
      }
      if (
        target.field === "finishSizeImage" &&
        typeof target.finishIndex === "number" &&
        target.sizeKey
      ) {
        return content.story.interactive?.finishShowcase?.finishes?.[target.finishIndex]?.sizeImages?.[
          target.sizeKey
        ]?.imagePresentation;
      }
      if (
        (target.field === "featureTabImage" || target.field === "featureTabMobileImage") &&
        typeof target.tabIndex === "number"
      ) {
        return content.story.interactive?.featureTabs?.tabs?.[target.tabIndex]?.image?.imagePresentation;
      }
      if (target.field === "comparisonImage" && typeof target.columnIndex === "number") {
        return content.story.interactive?.comparison?.columns?.[target.columnIndex]?.imagePresentation;
      }
      if (target.field === "curatedItemImage" && typeof target.curatedIndex === "number") {
        return content.story.interactive?.curatedShowcase?.items?.[target.curatedIndex]?.imagePresentation;
      }
    }
    if (content.kind === "mac-studio") {
      if (target.field === "macStudioPanelImage" && typeof target.panelIndex === "number") {
        return content.story.panels?.[target.panelIndex]?.image?.imagePresentation;
      }
    }
    return undefined;
  }

  const section = content.sections.find((s) => s.id === target.sectionId);
  if (!section) return undefined;
  if (typeof target.galleryIndex === "number") {
    return section.galleryImagePresentations?.[target.galleryIndex];
  }
  if (typeof target.itemIndex === "number") {
    return section.itemImagePresentations?.[target.itemIndex];
  }
  if (target.field === "image" || target.field === "mobileImage") {
    return section.imagePresentation;
  }
  return undefined;
}

export function setLearnMoreTargetPresentation(
  content: LearnMoreContent,
  target: LearnMoreMediaTarget,
  presentation: ImagePresentationConfig | undefined
): LearnMoreContent {
  const next = structuredClone(content);

  if (!target.sectionId) {
    if (target.field === "heroImage" || target.field === "heroMobileImage" || target.field === "heroPoster") {
      if (next.kind === "editorial") {
        if (!next.story.hero) next.story.hero = { src: "", alt: next.story.name };
        next.story.hero.imagePresentation = presentation;
      } else {
        next.heroPresentation = presentation;
      }
      return next;
    }
    if (next.kind === "editorial") {
      if (
        (target.field === "highlightImage" || target.field === "highlightMobileImage") &&
        typeof target.highlightIndex === "number" &&
        next.story.highlights?.[target.highlightIndex]?.image
      ) {
        next.story.highlights[target.highlightIndex].image.imagePresentation = presentation;
        next.story.cmsHighlightsManaged = true;
        return next;
      }
      if (
        (target.field === "chapterImage" || target.field === "chapterMobileImage") &&
        typeof target.chapterIndex === "number" &&
        next.story.chapters?.[target.chapterIndex]?.image
      ) {
        next.story.chapters[target.chapterIndex].image!.imagePresentation = presentation;
        next.story.cmsChaptersManaged = true;
        return next;
      }
      if ((target.field === "finalImage" || target.field === "finalMobileImage") && next.story.finalImage) {
        next.story.finalImage.imagePresentation = presentation;
        return next;
      }
      if (
        target.field === "finishImage" &&
        typeof target.finishIndex === "number" &&
        next.story.interactive?.finishShowcase?.finishes?.[target.finishIndex]
      ) {
        next.story.interactive.finishShowcase.finishes[target.finishIndex].imagePresentation = presentation;
        next.story.cmsInteractiveManaged = true;
        return next;
      }
      if (
        target.field === "finishGalleryImage" &&
        typeof target.finishIndex === "number" &&
        typeof target.galleryIndex === "number" &&
        next.story.interactive?.finishShowcase?.finishes?.[target.finishIndex]?.gallery?.[target.galleryIndex]
      ) {
        next.story.interactive.finishShowcase.finishes[target.finishIndex].gallery![
          target.galleryIndex
        ].imagePresentation = presentation;
        next.story.cmsInteractiveManaged = true;
        return next;
      }
      if (
        target.field === "finishGalleryAppend" &&
        typeof target.finishIndex === "number" &&
        next.story.interactive?.finishShowcase?.finishes?.[target.finishIndex]?.gallery?.length
      ) {
        const gal = next.story.interactive.finishShowcase.finishes[target.finishIndex].gallery!;
        gal[gal.length - 1].imagePresentation = presentation;
        next.story.cmsInteractiveManaged = true;
        return next;
      }
      if (
        target.field === "finishSizeImage" &&
        typeof target.finishIndex === "number" &&
        target.sizeKey &&
        next.story.interactive?.finishShowcase?.finishes?.[target.finishIndex]?.sizeImages?.[target.sizeKey]
      ) {
        next.story.interactive.finishShowcase.finishes[target.finishIndex].sizeImages![
          target.sizeKey
        ].imagePresentation = presentation;
        next.story.cmsInteractiveManaged = true;
        return next;
      }
      if (
        (target.field === "featureTabImage" || target.field === "featureTabMobileImage") &&
        typeof target.tabIndex === "number" &&
        next.story.interactive?.featureTabs?.tabs?.[target.tabIndex]
      ) {
        next.story.interactive.featureTabs.tabs[target.tabIndex].image.imagePresentation = presentation;
        next.story.cmsInteractiveManaged = true;
        return next;
      }
      if (
        target.field === "comparisonImage" &&
        typeof target.columnIndex === "number" &&
        next.story.interactive?.comparison?.columns?.[target.columnIndex]
      ) {
        next.story.interactive.comparison.columns[target.columnIndex].imagePresentation = presentation;
        next.story.cmsInteractiveManaged = true;
        return next;
      }
      if (
        target.field === "curatedItemImage" &&
        typeof target.curatedIndex === "number" &&
        next.story.interactive?.curatedShowcase?.items?.[target.curatedIndex]
      ) {
        next.story.interactive.curatedShowcase.items[target.curatedIndex].imagePresentation = presentation;
        next.story.cmsInteractiveManaged = true;
        return next;
      }
    }
    if (next.kind === "mac-studio") {
      if (
        target.field === "macStudioPanelImage" &&
        typeof target.panelIndex === "number" &&
        next.story.panels?.[target.panelIndex]?.image
      ) {
        next.story.panels[target.panelIndex].image!.imagePresentation = presentation;
        return next;
      }
    }
    return next;
  }

  const section = next.sections.find((s) => s.id === target.sectionId);
  if (!section) return next;
  if (target.galleryAppend && section.images?.length) {
    section.galleryImagePresentations = [...(section.galleryImagePresentations || [])];
    section.galleryImagePresentations[section.images.length - 1] = presentation;
  } else if (typeof target.galleryIndex === "number") {
    section.galleryImagePresentations = [...(section.galleryImagePresentations || [])];
    section.galleryImagePresentations[target.galleryIndex] = presentation;
  } else if (typeof target.itemIndex === "number") {
    section.itemImagePresentations = [...(section.itemImagePresentations || [])];
    section.itemImagePresentations[target.itemIndex] = presentation;
  } else if (target.field === "image" || target.field === "mobileImage") {
    section.imagePresentation = presentation;
  }
  return next;
}

export function getLearnMoreMediaSource(
  content: LearnMoreContent,
  target: LearnMoreMediaTarget
): string | undefined {
  if (!target.sectionId) {
    if (target.field === "heroImage") {
      if (content.kind === "editorial") return content.story.hero.src;
      if (content.kind === "mac-studio") return content.story.image.src;
      return content.story.media.src;
    }
    if (target.field === "heroMobileImage") {
      if (content.kind === "editorial") return content.story.hero.mobileSrc;
      if (content.kind === "mac-studio") return content.story.image.mobileSrc;
      return undefined;
    }
    if (target.field === "heroVideo") {
      if (content.kind === "editorial") return content.story.hero.videoSrc;
      if (content.kind === "catalog" && content.story.media.type === "video") {
        return content.story.media.src;
      }
      return undefined;
    }
    if (target.field === "heroMobileVideo") {
      if (content.kind === "editorial") return content.story.hero.mobileVideoSrc;
      return undefined;
    }
    if (target.field === "heroPoster") {
      if (content.kind === "editorial") return content.story.hero.posterSrc || content.story.hero.src;
      return undefined;
    }
    if (content.kind === "editorial") {
      if (
        (target.field === "highlightImage" || target.field === "highlightMobileImage") &&
        typeof target.highlightIndex === "number"
      ) {
        const hl = content.story.highlights?.[target.highlightIndex];
        return target.field === "highlightMobileImage" ? hl?.image?.mobileSrc : hl?.image?.src;
      }
      if (
        (target.field === "chapterImage" || target.field === "chapterMobileImage") &&
        typeof target.chapterIndex === "number"
      ) {
        const ch = content.story.chapters?.[target.chapterIndex];
        return target.field === "chapterMobileImage" ? ch?.image?.mobileSrc : ch?.image?.src;
      }
      if (target.field === "finalImage") return content.story.finalImage?.src;
      if (target.field === "finalMobileImage") return content.story.finalImage?.mobileSrc;
      if (target.field === "finishImage" && typeof target.finishIndex === "number") {
        return content.story.interactive?.finishShowcase?.finishes?.[target.finishIndex]?.image;
      }
      if (
        target.field === "finishGalleryImage" &&
        typeof target.finishIndex === "number" &&
        typeof target.galleryIndex === "number"
      ) {
        return content.story.interactive?.finishShowcase?.finishes?.[target.finishIndex]?.gallery?.[
          target.galleryIndex
        ]?.src;
      }
      if (
        target.field === "finishSizeImage" &&
        typeof target.finishIndex === "number" &&
        target.sizeKey
      ) {
        return content.story.interactive?.finishShowcase?.finishes?.[target.finishIndex]?.sizeImages?.[
          target.sizeKey
        ]?.src;
      }
      if (
        (target.field === "featureTabImage" || target.field === "featureTabMobileImage") &&
        typeof target.tabIndex === "number"
      ) {
        const tab = content.story.interactive?.featureTabs?.tabs?.[target.tabIndex];
        return target.field === "featureTabMobileImage" ? tab?.image?.mobileSrc : tab?.image?.src;
      }
      if (target.field === "comparisonImage" && typeof target.columnIndex === "number") {
        return content.story.interactive?.comparison?.columns?.[target.columnIndex]?.image;
      }
      if (target.field === "curatedItemImage" && typeof target.curatedIndex === "number") {
        return content.story.interactive?.curatedShowcase?.items?.[target.curatedIndex]?.fallbackImage;
      }
      if (content.story.cinematicVideo) {
        if (target.field === "videoPoster") return content.story.cinematicVideo.poster;
        if (target.field === "videoSrc") return content.story.cinematicVideo.src;
        if (target.field === "mobileVideoSrc") return content.story.cinematicVideo.mobileSrc;
      }
    }
    if (content.kind === "mac-studio") {
      if (target.field === "macStudioPanelImage" && typeof target.panelIndex === "number") {
        return content.story.panels?.[target.panelIndex]?.image?.src;
      }
    }
    if (content.kind === "catalog") {
      if (target.field === "catalogHighlightImage" && typeof target.highlightIndex === "number") {
        return content.story.highlights?.[target.highlightIndex]?.media?.src;
      }
      if (target.field === "designImage") return content.story.designMedia?.src;
      if (target.field === "colorStoryImage") return content.story.colorStory?.media?.src;
      if (target.field === "catalogGalleryImage" && typeof target.galleryIndex === "number") {
        return content.story.galleryMedia?.[target.galleryIndex]?.src;
      }
    }
    return undefined;
  }

  const section = content.sections.find((item) => item.id === target.sectionId);
  if (!section) return undefined;
  if (typeof target.galleryIndex === "number") return section.images?.[target.galleryIndex];
  if (typeof target.itemIndex === "number") return section.items?.[target.itemIndex]?.image;
  if (target.field === "image") return section.image;
  if (target.field === "video") return section.video;
  if (target.field === "poster") return section.poster;
  if (target.field === "mobileVideo") return section.mobileVideo;
  if (target.field === "mobileImage") return section.mobileImage;
  return undefined;
}

export function replaceLearnMoreMedia(
  content: LearnMoreContent,
  target: LearnMoreMediaTarget,
  url: string,
  originalAspectRatio?: number
): LearnMoreContent {
  const next = structuredClone(content);
  if (!target.sectionId) {
    if (target.field === "heroImage") {
      if (next.kind === "editorial") {
        next.story.hero.src = url;
        next.story.hero.cmsAssetOverride = true;
      } else if (next.kind === "mac-studio") {
        next.story.image.src = url;
        next.story.image.cmsAssetOverride = true;
      } else {
        next.story.media.src = url;
        next.story.media.cmsAssetOverride = true;
      }
    } else if (target.field === "heroMobileImage") {
      if (next.kind === "editorial") {
        next.story.hero.mobileSrc = url;
        next.story.hero.cmsAssetOverride = true;
      } else if (next.kind === "mac-studio") {
        next.story.image.mobileSrc = url;
        next.story.image.cmsAssetOverride = true;
      }
    } else if (target.field === "heroVideo") {
      if (next.kind === "editorial") {
        next.story.hero.videoSrc = url;
        next.story.hero.mediaMode = url ? "video" : "image";
        next.story.hero.cmsAssetOverride = true;
      } else if (next.kind === "catalog") {
        next.story.media = {
          type: url ? "video" : "image",
          src: url || next.story.media.src,
          alt: next.story.media.alt || next.story.name,
          cmsAssetOverride: true,
        };
      }
    } else if (target.field === "heroMobileVideo") {
      if (next.kind === "editorial") {
        next.story.hero.mobileVideoSrc = url;
        next.story.hero.cmsAssetOverride = true;
      }
    } else if (target.field === "heroPoster") {
      if (next.kind === "editorial") {
        next.story.hero.posterSrc = url;
        if (!next.story.hero.src) {
          next.story.hero.src = url;
        }
        next.story.hero.cmsAssetOverride = true;
      }
    } else if (next.kind === "editorial") {
      if (
        (target.field === "highlightImage" || target.field === "highlightMobileImage") &&
        typeof target.highlightIndex === "number" &&
        next.story.highlights?.[target.highlightIndex]
      ) {
        const hl = next.story.highlights[target.highlightIndex];
        if (!hl.image) {
          hl.image = { src: "", alt: hl.title || next.story.name };
        }
        if (target.field === "highlightMobileImage") {
          hl.image.mobileSrc = url || undefined;
        } else {
          hl.image.src = url;
        }
        hl.image.cmsAssetOverride = true;
        next.story.cmsHighlightsManaged = true;
        return next;
      }

      if (
        (target.field === "chapterImage" || target.field === "chapterMobileImage") &&
        typeof target.chapterIndex === "number" &&
        next.story.chapters?.[target.chapterIndex]
      ) {
        const ch = next.story.chapters[target.chapterIndex];
        if (!ch.image) {
          ch.image = { src: "", alt: ch.title || next.story.name };
        }
        if (target.field === "chapterMobileImage") {
          ch.image.mobileSrc = url || undefined;
        } else {
          ch.image.src = url;
        }
        ch.image.cmsAssetOverride = true;
        next.story.cmsChaptersManaged = true;
        return next;
      }

      if (target.field === "finalImage" || target.field === "finalMobileImage") {
        if (!next.story.finalImage) {
          next.story.finalImage = { src: "", alt: next.story.name };
        }
        if (target.field === "finalMobileImage") {
          next.story.finalImage.mobileSrc = url || undefined;
        } else {
          next.story.finalImage.src = url;
        }
        next.story.finalImage.cmsAssetOverride = true;
        return next;
      }

      // Interactive modules image targets
      if (
        target.field === "finishImage" &&
        typeof target.finishIndex === "number" &&
        next.story.interactive?.finishShowcase?.finishes?.[target.finishIndex]
      ) {
        const fin = next.story.interactive.finishShowcase.finishes[target.finishIndex];
        fin.image = url;
        if (fin.gallery?.length && !fin.gallery[0].src) {
          fin.gallery[0].src = url;
        }
        next.story.cmsInteractiveManaged = true;
        return next;
      }

      if (
        target.field === "finishGalleryAppend" &&
        typeof target.finishIndex === "number" &&
        next.story.interactive?.finishShowcase?.finishes?.[target.finishIndex]
      ) {
        const fin = next.story.interactive.finishShowcase.finishes[target.finishIndex];
        fin.gallery = [
          ...(fin.gallery || []),
          {
            label: `Angle ${(fin.gallery?.length || 0) + 1}`,
            src: url,
            alt: `${next.story.name} in ${fin.name} view ${(fin.gallery?.length || 0) + 1}`,
          },
        ];
        if (!fin.image) fin.image = url;
        next.story.cmsInteractiveManaged = true;
        return next;
      }

      if (
        target.field === "finishGalleryImage" &&
        typeof target.finishIndex === "number" &&
        typeof target.galleryIndex === "number" &&
        next.story.interactive?.finishShowcase?.finishes?.[target.finishIndex]?.gallery?.[target.galleryIndex]
      ) {
        const fin = next.story.interactive.finishShowcase.finishes[target.finishIndex];
        fin.gallery![target.galleryIndex].src = url;
        if (target.galleryIndex === 0 && !fin.image) {
          fin.image = url;
        }
        next.story.cmsInteractiveManaged = true;
        return next;
      }

      if (
        target.field === "finishSizeImage" &&
        typeof target.finishIndex === "number" &&
        target.sizeKey &&
        next.story.interactive?.finishShowcase?.finishes?.[target.finishIndex]
      ) {
        const fin = next.story.interactive.finishShowcase.finishes[target.finishIndex];
        fin.sizeImages = { ...(fin.sizeImages || {}) };
        fin.sizeImages[target.sizeKey] = {
          ...(fin.sizeImages[target.sizeKey] || { alt: `${target.sizeKey} ${next.story.name} in ${fin.name}` }),
          src: url,
        };
        next.story.cmsInteractiveManaged = true;
        return next;
      }

      if (
        (target.field === "featureTabImage" || target.field === "featureTabMobileImage") &&
        typeof target.tabIndex === "number" &&
        next.story.interactive?.featureTabs?.tabs?.[target.tabIndex]
      ) {
        const tab = next.story.interactive.featureTabs.tabs[target.tabIndex];
        if (!tab.image) {
          tab.image = { src: "", alt: tab.title || next.story.name };
        }
        if (target.field === "featureTabMobileImage") {
          tab.image.mobileSrc = url || undefined;
        } else {
          tab.image.src = url;
        }
        tab.image.cmsAssetOverride = true;
        next.story.cmsInteractiveManaged = true;
        return next;
      }

      if (
        target.field === "comparisonImage" &&
        typeof target.columnIndex === "number" &&
        next.story.interactive?.comparison?.columns?.[target.columnIndex]
      ) {
        next.story.interactive.comparison.columns[target.columnIndex].image = url;
        next.story.cmsInteractiveManaged = true;
        return next;
      }

      if (
        target.field === "curatedItemImage" &&
        typeof target.curatedIndex === "number" &&
        next.story.interactive?.curatedShowcase?.items?.[target.curatedIndex]
      ) {
        next.story.interactive.curatedShowcase.items[target.curatedIndex].fallbackImage = url;
        next.story.cmsInteractiveManaged = true;
        return next;
      }

      if (!next.story.cinematicVideo) {
        next.story.cinematicVideo = {
          src: "",
          poster: next.story.hero.src || "",
          alt: `${next.story.name} cinematic film`,
          eyebrow: "Cinematic Hardware",
          headline: "Precision in continuous motion.",
          subheadline: "Autoplaying hardware film",
          aspectRatio: "16/9",
        };
      }
      if (target.field === "videoSrc") next.story.cinematicVideo.src = url;
      if (target.field === "mobileVideoSrc") next.story.cinematicVideo.mobileSrc = url;
      if (target.field === "videoPoster") next.story.cinematicVideo.poster = url;
    } else if (next.kind === "mac-studio") {
      if (
        target.field === "macStudioPanelImage" &&
        typeof target.panelIndex === "number" &&
        next.story.panels?.[target.panelIndex]
      ) {
        const panel = next.story.panels[target.panelIndex];
        panel.image = {
          ...(panel.image || { alt: panel.title || next.story.name }),
          src: url,
          cmsAssetOverride: true,
        };
      }
    } else if (next.kind === "catalog") {
      if (
        target.field === "catalogHighlightImage" &&
        typeof target.highlightIndex === "number" &&
        next.story.highlights?.[target.highlightIndex]
      ) {
        const hl = next.story.highlights[target.highlightIndex];
        hl.media = {
          ...(hl.media || { alt: hl.title || next.story.name }),
          src: url,
        };
      } else if (target.field === "designImage") {
        next.story.designMedia = {
          ...(next.story.designMedia || {
            type: "image" as const,
            alt: next.story.designTitle || next.story.name,
          }),
          type: "image" as const,
          src: url,
        };
      } else if (target.field === "colorStoryImage" && next.story.colorStory) {
        next.story.colorStory.media = {
          ...next.story.colorStory.media,
          src: url,
        };
      } else if (
        target.field === "catalogGalleryImage" &&
        typeof target.galleryIndex === "number" &&
        next.story.galleryMedia?.[target.galleryIndex]
      ) {
        next.story.galleryMedia[target.galleryIndex].src = url;
      }
    }
    return next;
  }

  const section = next.sections.find((item) => item.id === target.sectionId);
  if (!section) return next;
  if (target.galleryAppend) {
    section.images = [...(section.images || []), url];
  } else if (
    typeof target.galleryIndex === "number" &&
    section.images?.[target.galleryIndex] !== undefined
  ) {
    section.images[target.galleryIndex] = url;
  } else if (typeof target.itemIndex === "number" && section.items?.[target.itemIndex]) {
    section.items[target.itemIndex].image = url;
  } else if (target.field === "image" || target.field === "mobileImage") {
    section[target.field] = url;
    if (
      target.field === "image" &&
      !section.frameAspectRatio &&
      originalAspectRatio &&
      originalAspectRatio > 0
    ) {
      section.frameAspectRatio = originalAspectRatio;
    }
  } else if (target.field === "video" || target.field === "mobileVideo" || target.field === "poster") {
    section[target.field] = url;
  }
  return next;
}

/**
 * Enumerates every image slot displayed on a Learn More page in exact public page order,
 * preserving each image's page section, role, alt text, section surface, and replacement target.
 */
export function extractAllLearnMoreImages(content: LearnMoreContent | null): LearnMoreImageSlot[] {
  if (!content) return [];
  const slots: LearnMoreImageSlot[] = [];

  const pushCustomSectionsForPlacement = (placement: string, fallbackEnd = false) => {
    const handled = new Set(["after-hero", "after-highlights", "after-film", "end"]);
    (content.sections || []).forEach((section, sIdx) => {
      const p = section.placement || "end";
      const match = fallbackEnd ? p === "end" || !handled.has(p) : p === placement;
      if (!match) return;
      const label = section.internalName || section.title || `Custom Section #${sIdx + 1}`;
      const secBg = getLearnMoreTargetSectionBackground(content, { sectionId: section.id, field: "image" });
      if (section.type === "video") {
        if (section.poster) {
          slots.push({
            id: `section-${section.id}-poster`,
            sectionGroup: "Custom Section",
            sectionTitle: label,
            roleLabel: `Section #${sIdx + 1} Video Poster`,
            url: section.poster,
            alt: section.alt || label,
            enabled: section.enabled !== false,
            outlineKey: section.id,
            sectionBackground: "#000000",
            target: { sectionId: section.id, field: "poster" },
          });
        }
      } else if (section.image) {
        slots.push({
          id: `section-${section.id}-image`,
          sectionGroup: "Custom Section",
          sectionTitle: label,
          roleLabel: `Section #${sIdx + 1} Image`,
          url: section.image,
          mobileUrl: section.mobileImage,
          alt: section.alt || label,
          enabled: section.enabled !== false,
          outlineKey: section.id,
          sectionBackground: secBg,
          target: { sectionId: section.id, field: "image" },
          mobileTarget: { sectionId: section.id, field: "mobileImage" },
        });
      }
      (section.images || []).forEach((imgUrl, gIdx) => {
        if (!imgUrl) return;
        slots.push({
          id: `section-${section.id}-gallery-${gIdx}`,
          sectionGroup: "Custom Section",
          sectionTitle: section.galleryCaptions?.[gIdx] || `${label} — Photo ${gIdx + 1}`,
          roleLabel: `Section #${sIdx + 1} Gallery #${gIdx + 1}`,
          url: imgUrl,
          alt: section.galleryCaptions?.[gIdx] || section.alt || label,
          enabled: section.enabled !== false,
          outlineKey: section.id,
          sectionBackground: secBg,
          target: { sectionId: section.id, field: "galleryImage", galleryIndex: gIdx },
        });
      });
      (section.items || []).forEach((item, itemIdx) => {
        if (!item.image) return;
        slots.push({
          id: `section-${section.id}-item-${itemIdx}`,
          sectionGroup: "Custom Section",
          sectionTitle: `${label} — ${item.label || `Item ${itemIdx + 1}`}`,
          roleLabel: `Section #${sIdx + 1} Item #${itemIdx + 1}`,
          url: item.image,
          alt: item.label || label,
          enabled: section.enabled !== false,
          outlineKey: section.id,
          sectionBackground: secBg,
          target: { sectionId: section.id, field: "itemImage", itemIndex: itemIdx },
        });
      });
    });
  };

  if (content.kind === "editorial") {
    const hero = content.story.hero;
    slots.push({
      id: "hero-primary",
      sectionGroup: "Hero",
      sectionTitle: content.story.name,
      roleLabel: hero?.mediaMode === "video" ? "Hero Poster / Fallback Image" : "Top Hero Image",
      url: hero?.mediaMode === "video" ? hero.posterSrc || hero.src || "" : hero?.src || "",
      mobileUrl: hero?.mobileSrc,
      alt: hero?.alt || content.story.name,
      enabled: true,
      outlineKey: "hero",
      sectionBackground: getLearnMoreTargetSectionBackground(content, { field: "heroImage" }),
      target: { field: hero?.mediaMode === "video" ? "heroPoster" : "heroImage" },
      mobileTarget: { field: "heroMobileImage" },
    });

    pushCustomSectionsForPlacement("after-hero");

    (content.story.highlights || []).forEach((hl, idx) => {
      slots.push({
        id: `highlight-${idx}`,
        sectionGroup: "Highlights Carousel",
        sectionTitle: `${hl.label || `Highlight ${idx + 1}`}: ${hl.title}`,
        roleLabel: `Highlight Card #${idx + 1}`,
        url: hl.image?.src || "",
        mobileUrl: hl.image?.mobileSrc,
        alt: hl.image?.alt || hl.title,
        enabled: hl.enabled !== false && !content.story.hiddenBlocks?.highlights,
        outlineKey: `highlight:${idx}`,
        sectionBackground: toneToBackgroundHex(hl.tone || "light"),
        target: { field: "highlightImage", highlightIndex: idx },
        mobileTarget: { field: "highlightMobileImage", highlightIndex: idx },
      });
    });

    const finishShowcase = content.story.interactive?.finishShowcase;
    if (finishShowcase?.finishes?.length) {
      const finBg = finishShowcase.tone === "ink" || finishShowcase.tone === "plum" ? "#111113" : "#ffffff";
      finishShowcase.finishes.forEach((fin, fIdx) => {
        if (fin.gallery && fin.gallery.length > 0) {
          fin.gallery.forEach((ang, gIdx) => {
            slots.push({
              id: `finish-${fIdx}-gal-${gIdx}`,
              sectionGroup: "Finish & Product Gallery",
              sectionTitle: `${fin.name} — ${ang.label || `Angle ${gIdx + 1}`}`,
              roleLabel: `${fin.name} Gallery #${gIdx + 1}`,
              url: ang.src || "",
              alt: ang.alt || `${content.story.name} ${fin.name}`,
              enabled: finishShowcase.enabled !== false && !content.story.hiddenBlocks?.["finish-showcase"],
              outlineKey: "finish-studio",
              sectionBackground: finBg,
              target: { field: "finishGalleryImage", finishIndex: fIdx, galleryIndex: gIdx },
            });
          });
        } else if (fin.image) {
          slots.push({
            id: `finish-${fIdx}-primary`,
            sectionGroup: "Finish & Product Gallery",
            sectionTitle: `${fin.name} Finish`,
            roleLabel: `${fin.name} Studio Image`,
            url: fin.image,
            alt: fin.alt || `${content.story.name} ${fin.name}`,
            enabled: finishShowcase.enabled !== false && !content.story.hiddenBlocks?.["finish-showcase"],
            outlineKey: "finish-studio",
            sectionBackground: finBg,
            target: { field: "finishImage", finishIndex: fIdx },
          });
        }
      });
    }

    pushCustomSectionsForPlacement("after-highlights");

    if (content.story.cinematicVideo) {
      slots.push({
        id: "cinematic-video-poster",
        sectionGroup: "Cinematic Video",
        sectionTitle: content.story.cinematicVideo.headline || "Cinematic Video",
        roleLabel: "Video Poster Frame",
        url: content.story.cinematicVideo.poster || "",
        alt: content.story.cinematicVideo.alt || `${content.story.name} film poster`,
        enabled: !content.story.hiddenBlocks?.["cinematic-video"],
        outlineKey: "video",
        sectionBackground: "#000000",
        target: { field: "videoPoster" },
      });
    }

    pushCustomSectionsForPlacement("after-film");

    const featureTabs = content.story.interactive?.featureTabs;
    if (featureTabs?.tabs?.length) {
      featureTabs.tabs.forEach((tab, tIdx) => {
        slots.push({
          id: `feature-tab-${tab.id || tIdx}`,
          sectionGroup: "Feature Tabs",
          sectionTitle: `${tab.label}: ${tab.title}`,
          roleLabel: `Feature Tab #${tIdx + 1}`,
          url: tab.image?.src || "",
          mobileUrl: tab.image?.mobileSrc,
          alt: tab.image?.alt || tab.title,
          enabled: featureTabs.enabled !== false && !content.story.hiddenBlocks?.["feature-tabs"],
          outlineKey: "feature-tabs",
          sectionBackground:
            featureTabs.tone === "ink" || tab.tone === "ink" ? "#131317" : "#f5f5f7",
          target: { field: "featureTabImage", tabIndex: tIdx },
          mobileTarget: { field: "featureTabMobileImage", tabIndex: tIdx },
        });
      });
    }

    (content.story.chapters || []).forEach((ch, idx) => {
      if (!ch.image?.src) return;
      slots.push({
        id: `chapter-${ch.id || idx}`,
        sectionGroup: "Editorial Chapter",
        sectionTitle: `${ch.label || `Chapter ${idx + 1}`}: ${ch.title}`,
        roleLabel: `Chapter #${idx + 1} Image`,
        url: ch.image.src,
        mobileUrl: ch.image.mobileSrc,
        alt: ch.image.alt || ch.title,
        enabled: ch.enabled !== false && !content.story.hiddenBlocks?.chapters,
        outlineKey: `chapter:${idx}`,
        sectionBackground: toneToBackgroundHex(ch.tone || (idx % 2 === 0 ? "light" : "ink")),
        target: { field: "chapterImage", chapterIndex: idx },
        mobileTarget: { field: "chapterMobileImage", chapterIndex: idx },
      });
    });

    const comparison = content.story.interactive?.comparison;
    if (comparison?.columns?.length) {
      comparison.columns.forEach((col, cIdx) => {
        if (!col.image) return;
        slots.push({
          id: `compare-col-${col.slug || cIdx}`,
          sectionGroup: "Comparison Table",
          sectionTitle: col.name,
          roleLabel: `Compare Column #${cIdx + 1}`,
          url: col.image,
          alt: col.alt || col.name,
          enabled: comparison.enabled !== false && !content.story.hiddenBlocks?.comparison,
          outlineKey: "comparison",
          sectionBackground: "#ffffff",
          target: { field: "comparisonImage", columnIndex: cIdx },
        });
      });
    }

    pushCustomSectionsForPlacement("end", true);

    const curated = content.story.interactive?.curatedShowcase;
    if (curated?.items?.length) {
      curated.items.forEach((item, iIdx) => {
        if (!item.fallbackImage) return;
        slots.push({
          id: `curated-${item.productSlug}-${iIdx}`,
          sectionGroup: "Curated Shelf",
          sectionTitle: item.customTitle || item.productSlug,
          roleLabel: `Curated Pick #${iIdx + 1}`,
          url: item.fallbackImage,
          alt: item.customTitle || item.productSlug,
          enabled: curated.enabled !== false && !content.story.hiddenBlocks?.["curated-shelf"],
          outlineKey: "curated-shelf",
          sectionBackground: "#ffffff",
          target: { field: "curatedItemImage", curatedIndex: iIdx },
        });
      });
    }

    if (content.story.finalImage?.src) {
      slots.push({
        id: "final-banner-image",
        sectionGroup: "Final Banner",
        sectionTitle: `${content.story.name} Closing Visual`,
        roleLabel: "Final CTA Banner Image",
        url: content.story.finalImage.src,
        mobileUrl: content.story.finalImage.mobileSrc,
        alt: content.story.finalImage.alt || content.story.name,
        enabled: !content.story.hiddenBlocks?.["final-banner"],
        outlineKey: "final-image",
        sectionBackground: "#f5f5f7",
        target: { field: "finalImage" },
        mobileTarget: { field: "finalMobileImage" },
      });
    }

    return slots;
  }

  if (content.kind === "mac-studio") {
    slots.push({
      id: "mac-studio-hero",
      sectionGroup: "Hero",
      sectionTitle: content.story.name,
      roleLabel: "Hero Hardware Image",
      url: content.story.image?.src || "",
      mobileUrl: content.story.image?.mobileSrc,
      alt: content.story.image?.alt || content.story.name,
      enabled: true,
      outlineKey: "hero",
      sectionBackground: "#000000",
      target: { field: "heroImage" },
      mobileTarget: { field: "heroMobileImage" },
    });
    (content.story.panels || []).forEach((panel, pIdx) => {
      slots.push({
        id: `mac-studio-panel-${panel.id || pIdx}`,
        sectionGroup: "Editorial Chapter",
        sectionTitle: `${panel.eyebrow}: ${panel.title}`,
        roleLabel: `Panel #${pIdx + 1} Image`,
        url: panel.image?.src || "",
        alt: panel.image?.alt || panel.title,
        enabled: panel.enabled !== false,
        outlineKey: `panel:${pIdx}`,
        sectionBackground: toneToBackgroundHex(panel.tone || "light"),
        target: { field: "macStudioPanelImage", panelIndex: pIdx },
      });
    });
  } else if (content.kind === "catalog") {
    if (content.story.media?.type === "image") {
      slots.push({
        id: "catalog-hero",
        sectionGroup: "Hero",
        sectionTitle: content.story.name,
        roleLabel: "Top Hero Image",
        url: content.story.media.src || "",
        alt: content.story.media.alt || content.story.name,
        enabled: true,
        outlineKey: "hero",
        sectionBackground: content.story.theme === "ink" ? "#000000" : "#f5f5f7",
        target: { field: "heroImage" },
      });
    }
    (content.story.highlights || []).forEach((hl, idx) => {
      if (hl.media?.src) {
        slots.push({
          id: `catalog-highlight-${idx}`,
          sectionGroup: "Highlights Carousel",
          sectionTitle: `${hl.label}: ${hl.title}`,
          roleLabel: `Highlight Card #${idx + 1}`,
          url: hl.media.src,
          alt: hl.media.alt || hl.title,
          enabled: true,
          outlineKey: `catalog-highlight:${idx}`,
          sectionBackground: toneToBackgroundHex(hl.tone),
          target: { field: "catalogHighlightImage", highlightIndex: idx },
        });
      }
    });
    if (content.story.designMedia?.src) {
      slots.push({
        id: "catalog-design",
        sectionGroup: "Design & Finishes",
        sectionTitle: content.story.designTitle || "Design",
        roleLabel: "Design Showcase Image",
        url: content.story.designMedia.src,
        alt: content.story.designMedia.alt || content.story.designTitle || "Design",
        enabled: true,
        outlineKey: "catalog-design",
        sectionBackground: "#ffffff",
        target: { field: "designImage" },
      });
    }
    if (content.story.colorStory?.media?.src) {
      slots.push({
        id: "catalog-color-story",
        sectionGroup: "Design & Finishes",
        sectionTitle: content.story.colorStory.title || "Colors",
        roleLabel: "Color Story Image",
        url: content.story.colorStory.media.src,
        alt: content.story.colorStory.media.alt || content.story.colorStory.title,
        enabled: true,
        outlineKey: "catalog-color",
        sectionBackground: "#f5f5f7",
        target: { field: "colorStoryImage" },
      });
    }
    (content.story.galleryMedia || []).forEach((g, idx) => {
      slots.push({
        id: `catalog-gallery-${idx}`,
        sectionGroup: "Design & Finishes",
        sectionTitle: g.alt || `Gallery Photo #${idx + 1}`,
        roleLabel: `Gallery Image #${idx + 1}`,
        url: g.src || "",
        alt: g.alt || content.story.name,
        enabled: true,
        outlineKey: `catalog-gallery:${idx}`,
        sectionBackground: "#f5f5f7",
        target: { field: "catalogGalleryImage", galleryIndex: idx },
      });
    });
  }

  // Remaining custom sections for non-editorial templates
  pushCustomSectionsForPlacement("after-hero");
  pushCustomSectionsForPlacement("after-highlights");
  pushCustomSectionsForPlacement("after-film");
  pushCustomSectionsForPlacement("end", true);

  return slots;
}
