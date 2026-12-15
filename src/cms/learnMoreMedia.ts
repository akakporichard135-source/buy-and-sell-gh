import {
  DEFAULT_LEARN_MORE_BLOCK_ORDER,
  type EditorialTone,
  type LearnMoreBlockKey,
} from "../catalog/editorialStories";
import { getLearnMoreInteractiveExperience } from "../catalog/learnMoreModules";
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

export type LearnMoreImageType =
  | "hero"
  | "highlight"
  | "finish"
  | "gallery"
  | "feature"
  | "chapter"
  | "comparison"
  | "curated"
  | "section"
  | "banner"
  | "video-poster";

export type LearnMoreAssetSourceKind = "builtin" | "custom-upload" | "override";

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
  imageType: LearnMoreImageType;
  imageTypeLabel: string;
  assetSource: LearnMoreAssetSourceKind;
  sectionNavKey: string;
  sectionTitle: string;
  roleLabel: string;
  url: string;
  mobileUrl?: string;
  alt: string;
  fit?: "contain" | "cover";
  position?: string;
  supportsAlt: boolean;
  supportsFitAndPosition: boolean;
  presentation?: ImagePresentationConfig;
  bundledDefaultUrl?: string;
  enabled: boolean;
  outlineKey: string;
  sectionBackground?: string;
  target: LearnMoreMediaTarget;
  mobileTarget?: LearnMoreMediaTarget;
}

export interface LearnMoreSectionNavChild {
  outlineKey: string;
  label: string;
  imageCount: number;
  enabled: boolean;
}

export interface LearnMoreSectionNavItem {
  navKey: string;
  outlineKey: string;
  label: string;
  shortType: string;
  imageCount: number;
  enabled: boolean;
  children?: LearnMoreSectionNavChild[];
}

export function classifyLearnMoreImageSource(params: {
  url?: string | null;
  presentation?: ImagePresentationConfig | null;
  bundledDefaultUrl?: string | null;
  cmsAssetOverride?: boolean;
}): LearnMoreAssetSourceKind {
  const url = (params.url || "").trim();
  if (!url) return "builtin";
  if (url.startsWith("local-media://") || url.includes("/storage/v1/object/")) {
    return "custom-upload";
  }
  const bundled = (params.bundledDefaultUrl || "").trim();
  const hasCutoutOverride = Boolean(
    params.presentation?.processedImageUrl && params.presentation?.backdropBlend === "cutout"
  );
  if (hasCutoutOverride) return "override";
  if (bundled && url !== bundled) {
    return /^https?:\/\//i.test(url) ? "custom-upload" : "override";
  }
  if (params.cmsAssetOverride && (!bundled || url !== bundled)) {
    return "override";
  }
  if (/^https?:\/\//i.test(url)) {
    return "custom-upload";
  }
  return "builtin";
}

function normalizeSlotUrlForCompare(url?: string | null): string {
  return (url || "").trim();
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
      const ensureInteractive = () => {
        if (!next.story.interactive) {
          const bundled = getLearnMoreInteractiveExperience(next.story.slug);
          next.story.interactive = bundled ? structuredClone(bundled) : {};
        }
        return next.story.interactive;
      };
      if (target.field === "finishImage" && typeof target.finishIndex === "number") {
        const fin = ensureInteractive().finishShowcase?.finishes?.[target.finishIndex];
        if (fin) {
          fin.imagePresentation = presentation;
          next.story.cmsInteractiveManaged = true;
          return next;
        }
      }
      if (
        target.field === "finishGalleryImage" &&
        typeof target.finishIndex === "number" &&
        typeof target.galleryIndex === "number"
      ) {
        const ang = ensureInteractive().finishShowcase?.finishes?.[target.finishIndex]?.gallery?.[target.galleryIndex];
        if (ang) {
          ang.imagePresentation = presentation;
          next.story.cmsInteractiveManaged = true;
          return next;
        }
      }
      if (target.field === "finishGalleryAppend" && typeof target.finishIndex === "number") {
        const gal = ensureInteractive().finishShowcase?.finishes?.[target.finishIndex]?.gallery;
        if (gal?.length) {
          gal[gal.length - 1].imagePresentation = presentation;
          next.story.cmsInteractiveManaged = true;
          return next;
        }
      }
      if (target.field === "finishSizeImage" && typeof target.finishIndex === "number" && target.sizeKey) {
        const sizeImg = ensureInteractive().finishShowcase?.finishes?.[target.finishIndex]?.sizeImages?.[target.sizeKey];
        if (sizeImg) {
          sizeImg.imagePresentation = presentation;
          next.story.cmsInteractiveManaged = true;
          return next;
        }
      }
      if (
        (target.field === "featureTabImage" || target.field === "featureTabMobileImage") &&
        typeof target.tabIndex === "number"
      ) {
        const tab = ensureInteractive().featureTabs?.tabs?.[target.tabIndex];
        if (tab?.image) {
          tab.image.imagePresentation = presentation;
          next.story.cmsInteractiveManaged = true;
          return next;
        }
      }
      if (target.field === "comparisonImage" && typeof target.columnIndex === "number") {
        const col = ensureInteractive().comparison?.columns?.[target.columnIndex];
        if (col) {
          col.imagePresentation = presentation;
          next.story.cmsInteractiveManaged = true;
          return next;
        }
      }
      if (target.field === "curatedItemImage" && typeof target.curatedIndex === "number") {
        const item = ensureInteractive().curatedShowcase?.items?.[target.curatedIndex];
        if (item) {
          item.imagePresentation = presentation;
          next.story.cmsInteractiveManaged = true;
          return next;
        }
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

      // Ensure interactive modules are initialized from bundled experience before mutating any interactive slot
      const ensureStoryInteractive = () => {
        if (!next.story.interactive) {
          const bundled = getLearnMoreInteractiveExperience(next.story.slug);
          next.story.interactive = bundled ? structuredClone(bundled) : {};
        }
        return next.story.interactive;
      };

      // Interactive modules image targets
      if (target.field === "finishImage" && typeof target.finishIndex === "number") {
        const inter = ensureStoryInteractive();
        const fin = inter.finishShowcase?.finishes?.[target.finishIndex];
        if (fin) {
          fin.image = url;
          if (fin.gallery?.length && !fin.gallery[0].src) {
            fin.gallery[0].src = url;
          }
          next.story.cmsInteractiveManaged = true;
          return next;
        }
      }

      if (target.field === "finishGalleryAppend" && typeof target.finishIndex === "number") {
        const inter = ensureStoryInteractive();
        const fin = inter.finishShowcase?.finishes?.[target.finishIndex];
        if (fin) {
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
      }

      if (
        target.field === "finishGalleryImage" &&
        typeof target.finishIndex === "number" &&
        typeof target.galleryIndex === "number"
      ) {
        const inter = ensureStoryInteractive();
        const fin = inter.finishShowcase?.finishes?.[target.finishIndex];
        if (fin?.gallery?.[target.galleryIndex]) {
          fin.gallery[target.galleryIndex].src = url;
          if (target.galleryIndex === 0 && !fin.image) {
            fin.image = url;
          }
          next.story.cmsInteractiveManaged = true;
          return next;
        }
      }

      if (
        target.field === "finishSizeImage" &&
        typeof target.finishIndex === "number" &&
        target.sizeKey
      ) {
        const inter = ensureStoryInteractive();
        const fin = inter.finishShowcase?.finishes?.[target.finishIndex];
        if (fin) {
          fin.sizeImages = { ...(fin.sizeImages || {}) };
          fin.sizeImages[target.sizeKey] = {
            ...(fin.sizeImages[target.sizeKey] || { alt: `${target.sizeKey} ${next.story.name} in ${fin.name}` }),
            src: url,
          };
          next.story.cmsInteractiveManaged = true;
          return next;
        }
      }

      if (
        (target.field === "featureTabImage" || target.field === "featureTabMobileImage") &&
        typeof target.tabIndex === "number"
      ) {
        const inter = ensureStoryInteractive();
        const tab = inter.featureTabs?.tabs?.[target.tabIndex];
        if (tab) {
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
      }

      if (target.field === "comparisonImage" && typeof target.columnIndex === "number") {
        const inter = ensureStoryInteractive();
        if (inter.comparison?.columns?.[target.columnIndex]) {
          inter.comparison.columns[target.columnIndex].image = url;
          next.story.cmsInteractiveManaged = true;
          return next;
        }
      }

      if (target.field === "curatedItemImage" && typeof target.curatedIndex === "number") {
        const inter = ensureStoryInteractive();
        if (inter.curatedShowcase?.items?.[target.curatedIndex]) {
          inter.curatedShowcase.items[target.curatedIndex].fallbackImage = url;
          next.story.cmsInteractiveManaged = true;
          return next;
        }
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
 * Reads the alternative text (`alt`) for any Learn More image slot.
 */
export function getLearnMoreTargetAlt(
  content: LearnMoreContent | null,
  target: LearnMoreMediaTarget
): string {
  if (!content) return "";
  if (!target.sectionId) {
    if (target.field === "heroImage" || target.field === "heroMobileImage" || target.field === "heroPoster") {
      if (content.kind === "editorial") return content.story.hero?.alt || "";
      if (content.kind === "mac-studio") return content.story.image?.alt || "";
      return content.story.media?.alt || "";
    }
    if (content.kind === "editorial") {
      const inter = content.story.interactive ?? getLearnMoreInteractiveExperience(content.story.slug);
      if (
        (target.field === "highlightImage" || target.field === "highlightMobileImage") &&
        typeof target.highlightIndex === "number"
      ) {
        return content.story.highlights?.[target.highlightIndex]?.image?.alt || "";
      }
      if (
        (target.field === "chapterImage" || target.field === "chapterMobileImage") &&
        typeof target.chapterIndex === "number"
      ) {
        return content.story.chapters?.[target.chapterIndex]?.image?.alt || "";
      }
      if (target.field === "finalImage" || target.field === "finalMobileImage") {
        return content.story.finalImage?.alt || "";
      }
      if (target.field === "videoPoster") return content.story.cinematicVideo?.alt || "";
      if (target.field === "finishImage" && typeof target.finishIndex === "number") {
        return inter?.finishShowcase?.finishes?.[target.finishIndex]?.alt || "";
      }
      if (
        target.field === "finishGalleryImage" &&
        typeof target.finishIndex === "number" &&
        typeof target.galleryIndex === "number"
      ) {
        return inter?.finishShowcase?.finishes?.[target.finishIndex]?.gallery?.[target.galleryIndex]?.alt || "";
      }
      if (target.field === "finishSizeImage" && typeof target.finishIndex === "number" && target.sizeKey) {
        return inter?.finishShowcase?.finishes?.[target.finishIndex]?.sizeImages?.[target.sizeKey]?.alt || "";
      }
      if (
        (target.field === "featureTabImage" || target.field === "featureTabMobileImage") &&
        typeof target.tabIndex === "number"
      ) {
        return inter?.featureTabs?.tabs?.[target.tabIndex]?.image?.alt || "";
      }
      if (target.field === "comparisonImage" && typeof target.columnIndex === "number") {
        return inter?.comparison?.columns?.[target.columnIndex]?.alt || "";
      }
      if (target.field === "curatedItemImage" && typeof target.curatedIndex === "number") {
        return inter?.curatedShowcase?.items?.[target.curatedIndex]?.customTitle || "";
      }
    }
    if (content.kind === "mac-studio" && target.field === "macStudioPanelImage" && typeof target.panelIndex === "number") {
      return content.story.panels?.[target.panelIndex]?.image?.alt || "";
    }
    if (content.kind === "catalog") {
      if (target.field === "catalogHighlightImage" && typeof target.highlightIndex === "number") {
        return content.story.highlights?.[target.highlightIndex]?.media?.alt || "";
      }
      if (target.field === "designImage") return content.story.designMedia?.alt || "";
      if (target.field === "colorStoryImage") return content.story.colorStory?.media?.alt || "";
      if (target.field === "catalogGalleryImage" && typeof target.galleryIndex === "number") {
        return content.story.galleryMedia?.[target.galleryIndex]?.alt || "";
      }
    }
    return "";
  }

  const section = content.sections.find((s) => s.id === target.sectionId);
  if (!section) return "";
  if (typeof target.galleryIndex === "number") {
    return section.galleryCaptions?.[target.galleryIndex] || section.alt || "";
  }
  if (typeof target.itemIndex === "number") {
    return section.items?.[target.itemIndex]?.label || "";
  }
  return section.alt || "";
}

/**
 * Updates the alternative text (`alt`) for any Learn More image slot cleanly without altering unrelated slots.
 */
export function setLearnMoreTargetAlt(
  content: LearnMoreContent,
  target: LearnMoreMediaTarget,
  alt: string
): LearnMoreContent {
  const next = structuredClone(content);
  if (!target.sectionId) {
    if (target.field === "heroImage" || target.field === "heroMobileImage" || target.field === "heroPoster") {
      if (next.kind === "editorial") {
        if (!next.story.hero) next.story.hero = { src: "", alt };
        else next.story.hero.alt = alt;
      } else if (next.kind === "mac-studio") {
        next.story.image.alt = alt;
      } else {
        next.story.media.alt = alt;
      }
      return next;
    }
    if (next.kind === "editorial") {
      const ensureInter = () => {
        if (!next.story.interactive) {
          const bundled = getLearnMoreInteractiveExperience(next.story.slug);
          next.story.interactive = bundled ? structuredClone(bundled) : {};
        }
        return next.story.interactive;
      };
      if (
        (target.field === "highlightImage" || target.field === "highlightMobileImage") &&
        typeof target.highlightIndex === "number" &&
        next.story.highlights?.[target.highlightIndex]?.image
      ) {
        next.story.highlights[target.highlightIndex].image.alt = alt;
        next.story.cmsHighlightsManaged = true;
        return next;
      }
      if (
        (target.field === "chapterImage" || target.field === "chapterMobileImage") &&
        typeof target.chapterIndex === "number" &&
        next.story.chapters?.[target.chapterIndex]?.image
      ) {
        next.story.chapters[target.chapterIndex].image!.alt = alt;
        next.story.cmsChaptersManaged = true;
        return next;
      }
      if ((target.field === "finalImage" || target.field === "finalMobileImage") && next.story.finalImage) {
        next.story.finalImage.alt = alt;
        return next;
      }
      if (target.field === "videoPoster" && next.story.cinematicVideo) {
        next.story.cinematicVideo.alt = alt;
        return next;
      }
      if (target.field === "finishImage" && typeof target.finishIndex === "number") {
        const fin = ensureInter().finishShowcase?.finishes?.[target.finishIndex];
        if (fin) {
          fin.alt = alt;
          next.story.cmsInteractiveManaged = true;
        }
        return next;
      }
      if (
        target.field === "finishGalleryImage" &&
        typeof target.finishIndex === "number" &&
        typeof target.galleryIndex === "number"
      ) {
        const ang = ensureInter().finishShowcase?.finishes?.[target.finishIndex]?.gallery?.[target.galleryIndex];
        if (ang) {
          ang.alt = alt;
          next.story.cmsInteractiveManaged = true;
        }
        return next;
      }
      if (target.field === "finishSizeImage" && typeof target.finishIndex === "number" && target.sizeKey) {
        const sz = ensureInter().finishShowcase?.finishes?.[target.finishIndex]?.sizeImages?.[target.sizeKey];
        if (sz) {
          sz.alt = alt;
          next.story.cmsInteractiveManaged = true;
        }
        return next;
      }
      if (
        (target.field === "featureTabImage" || target.field === "featureTabMobileImage") &&
        typeof target.tabIndex === "number"
      ) {
        const tab = ensureInter().featureTabs?.tabs?.[target.tabIndex];
        if (tab?.image) {
          tab.image.alt = alt;
          next.story.cmsInteractiveManaged = true;
        }
        return next;
      }
      if (target.field === "comparisonImage" && typeof target.columnIndex === "number") {
        const col = ensureInter().comparison?.columns?.[target.columnIndex];
        if (col) {
          col.alt = alt;
          next.story.cmsInteractiveManaged = true;
        }
        return next;
      }
      if (target.field === "curatedItemImage" && typeof target.curatedIndex === "number") {
        const item = ensureInter().curatedShowcase?.items?.[target.curatedIndex];
        if (item) {
          item.customTitle = alt;
          next.story.cmsInteractiveManaged = true;
        }
        return next;
      }
    }
    if (
      next.kind === "mac-studio" &&
      target.field === "macStudioPanelImage" &&
      typeof target.panelIndex === "number" &&
      next.story.panels?.[target.panelIndex]?.image
    ) {
      next.story.panels[target.panelIndex].image!.alt = alt;
      return next;
    }
    if (next.kind === "catalog") {
      if (
        target.field === "catalogHighlightImage" &&
        typeof target.highlightIndex === "number" &&
        next.story.highlights?.[target.highlightIndex]?.media
      ) {
        next.story.highlights[target.highlightIndex].media!.alt = alt;
      } else if (target.field === "designImage" && next.story.designMedia) {
        next.story.designMedia.alt = alt;
      } else if (target.field === "colorStoryImage" && next.story.colorStory) {
        next.story.colorStory.media.alt = alt;
      } else if (
        target.field === "catalogGalleryImage" &&
        typeof target.galleryIndex === "number" &&
        next.story.galleryMedia?.[target.galleryIndex]
      ) {
        next.story.galleryMedia[target.galleryIndex].alt = alt;
      }
    }
    return next;
  }

  const section = next.sections.find((s) => s.id === target.sectionId);
  if (!section) return next;
  if (typeof target.galleryIndex === "number") {
    section.galleryCaptions = [...(section.galleryCaptions || [])];
    section.galleryCaptions[target.galleryIndex] = alt;
  } else if (typeof target.itemIndex === "number" && section.items?.[target.itemIndex]) {
    section.items[target.itemIndex].label = alt;
  } else {
    section.alt = alt;
  }
  return next;
}

/**
 * Reads native fit (`contain` | `cover`) and focal position for slots that store them directly.
 */
export function getLearnMoreTargetFitAndPosition(
  content: LearnMoreContent | null,
  target: LearnMoreMediaTarget
): { fit?: "contain" | "cover"; position?: string; supported: boolean } {
  if (!content) return { supported: false };
  if (!target.sectionId) {
    if (content.kind === "editorial") {
      if (target.field === "heroImage" || target.field === "heroMobileImage" || target.field === "heroPoster") {
        return { fit: content.story.hero?.fit, position: content.story.hero?.position, supported: true };
      }
      if (
        (target.field === "highlightImage" || target.field === "highlightMobileImage") &&
        typeof target.highlightIndex === "number"
      ) {
        const img = content.story.highlights?.[target.highlightIndex]?.image;
        return { fit: img?.fit, position: img?.position, supported: true };
      }
      if (
        (target.field === "chapterImage" || target.field === "chapterMobileImage") &&
        typeof target.chapterIndex === "number"
      ) {
        const img = content.story.chapters?.[target.chapterIndex]?.image;
        return { fit: img?.fit, position: img?.position, supported: true };
      }
      if (target.field === "finalImage" || target.field === "finalMobileImage") {
        return { fit: content.story.finalImage?.fit, position: content.story.finalImage?.position, supported: true };
      }
      if (
        (target.field === "featureTabImage" || target.field === "featureTabMobileImage") &&
        typeof target.tabIndex === "number"
      ) {
        const inter = content.story.interactive ?? getLearnMoreInteractiveExperience(content.story.slug);
        const img = inter?.featureTabs?.tabs?.[target.tabIndex]?.image;
        return { fit: img?.fit, position: img?.position, supported: true };
      }
    }
    return { supported: false };
  }

  const section = content.sections.find((s) => s.id === target.sectionId);
  if (!section) return { supported: false };
  if (target.field === "image" || target.field === "mobileImage") {
    return { fit: section.fit, position: section.position, supported: true };
  }
  return { supported: false };
}

/**
 * Updates native fit (`contain` | `cover`) and focal position on any slot that supports them.
 */
export function setLearnMoreTargetFitAndPosition(
  content: LearnMoreContent,
  target: LearnMoreMediaTarget,
  patch: { fit?: "contain" | "cover"; position?: string }
): LearnMoreContent {
  const next = structuredClone(content);
  if (!target.sectionId) {
    if (next.kind === "editorial") {
      if (target.field === "heroImage" || target.field === "heroMobileImage" || target.field === "heroPoster") {
        if (!next.story.hero) next.story.hero = { src: "", alt: next.story.name };
        if (patch.fit !== undefined) next.story.hero.fit = patch.fit;
        if (patch.position !== undefined) next.story.hero.position = patch.position;
        return next;
      }
      if (
        (target.field === "highlightImage" || target.field === "highlightMobileImage") &&
        typeof target.highlightIndex === "number" &&
        next.story.highlights?.[target.highlightIndex]?.image
      ) {
        const img = next.story.highlights[target.highlightIndex].image;
        if (patch.fit !== undefined) img.fit = patch.fit;
        if (patch.position !== undefined) img.position = patch.position;
        next.story.cmsHighlightsManaged = true;
        return next;
      }
      if (
        (target.field === "chapterImage" || target.field === "chapterMobileImage") &&
        typeof target.chapterIndex === "number" &&
        next.story.chapters?.[target.chapterIndex]?.image
      ) {
        const img = next.story.chapters[target.chapterIndex].image!;
        if (patch.fit !== undefined) img.fit = patch.fit;
        if (patch.position !== undefined) img.position = patch.position;
        next.story.cmsChaptersManaged = true;
        return next;
      }
      if ((target.field === "finalImage" || target.field === "finalMobileImage") && next.story.finalImage) {
        if (patch.fit !== undefined) next.story.finalImage.fit = patch.fit;
        if (patch.position !== undefined) next.story.finalImage.position = patch.position;
        return next;
      }
      if (
        (target.field === "featureTabImage" || target.field === "featureTabMobileImage") &&
        typeof target.tabIndex === "number"
      ) {
        if (!next.story.interactive) {
          const bundled = getLearnMoreInteractiveExperience(next.story.slug);
          next.story.interactive = bundled ? structuredClone(bundled) : {};
        }
        const img = next.story.interactive.featureTabs?.tabs?.[target.tabIndex]?.image;
        if (img) {
          if (patch.fit !== undefined) img.fit = patch.fit;
          if (patch.position !== undefined) img.position = patch.position;
          next.story.cmsInteractiveManaged = true;
        }
        return next;
      }
    }
    return next;
  }

  const section = next.sections.find((s) => s.id === target.sectionId);
  if (!section) return next;
  if (target.field === "image" || target.field === "mobileImage") {
    if (patch.fit !== undefined) section.fit = patch.fit;
    if (patch.position !== undefined) section.position = patch.position;
  }
  return next;
}

/**
 * Non-destructively restores the original image for a Learn More slot:
 * 1. If the slot has a derived cutout (`processedImageUrl`) with a saved `originalImageUrl`, restores
 *    `originalImageUrl` and clears cutout-only metadata while keeping layout/scale intact.
 * 2. Otherwise, if `bundledContent` has a different original built-in asset for this exact slot,
 *    restores that bundled built-in URL cleanly without deleting any Supabase uploads.
 */
export function restoreLearnMoreTargetOriginalImage(
  content: LearnMoreContent,
  target: LearnMoreMediaTarget,
  bundledContent?: LearnMoreContent | null
): { next: LearnMoreContent; restoredUrl?: string; source?: "cutout-original" | "bundled-default" } {
  const pres = getLearnMoreTargetPresentation(content, target);
  if (pres?.originalImageUrl && pres.processedImageUrl) {
    let next = replaceLearnMoreMedia(content, target, pres.originalImageUrl);
    const cleanedPres: ImagePresentationConfig = { ...pres };
    delete cleanedPres.processedImageUrl;
    delete cleanedPres.backdropBlend;
    next = setLearnMoreTargetPresentation(next, target, cleanedPres);
    return { next, restoredUrl: pres.originalImageUrl, source: "cutout-original" };
  }

  if (bundledContent) {
    const bundledUrl = getLearnMoreMediaSource(bundledContent, target);
    const currentUrl = getLearnMoreMediaSource(content, target);
    if (bundledUrl && normalizeSlotUrlForCompare(bundledUrl) !== normalizeSlotUrlForCompare(currentUrl)) {
      let next = replaceLearnMoreMedia(content, target, bundledUrl);
      if (pres?.processedImageUrl || pres?.originalImageUrl) {
        const cleanedPres: ImagePresentationConfig = { ...pres };
        delete cleanedPres.processedImageUrl;
        delete cleanedPres.originalImageUrl;
        delete cleanedPres.detectedBackdropHex;
        next = setLearnMoreTargetPresentation(next, target, cleanedPres);
      }
      return { next, restoredUrl: bundledUrl, source: "bundled-default" };
    }
  }

  return { next: content };
}

/**
 * Enumerates every image slot displayed on a Learn More page in exact public page order,
 * preserving each image's page section, image type, asset provenance, fit/position,
 * presentation metadata, bundled original fallback, and replacement target.
 */
export function extractAllLearnMoreImages(
  content: LearnMoreContent | null,
  bundledContent?: LearnMoreContent | null
): LearnMoreImageSlot[] {
  if (!content) return [];
  const slots: LearnMoreImageSlot[] = [];

  const pushSlot = (
    raw: Omit<
      LearnMoreImageSlot,
      "assetSource" | "presentation" | "bundledDefaultUrl" | "fit" | "position" | "supportsAlt" | "supportsFitAndPosition"
    > & { cmsAssetOverride?: boolean; supportsAlt?: boolean }
  ) => {
    const presentation = getLearnMoreTargetPresentation(content, raw.target);
    const bundledDefaultUrl = bundledContent ? getLearnMoreMediaSource(bundledContent, raw.target) : undefined;
    const fitPos = getLearnMoreTargetFitAndPosition(content, raw.target);
    const assetSource = classifyLearnMoreImageSource({
      url: raw.url,
      presentation,
      bundledDefaultUrl,
      cmsAssetOverride: raw.cmsAssetOverride,
    });
    const { cmsAssetOverride: _ignore, supportsAlt, ...rest } = raw;
    slots.push({
      ...rest,
      assetSource,
      presentation,
      bundledDefaultUrl,
      fit: fitPos.fit,
      position: fitPos.position,
      supportsAlt: supportsAlt !== false,
      supportsFitAndPosition: fitPos.supported,
    });
  };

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
          pushSlot({
            id: `section-${section.id}-poster`,
            sectionGroup: "Custom Section",
            imageType: "video-poster",
            imageTypeLabel: "Video Poster",
            sectionNavKey: section.id,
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
        pushSlot({
          id: `section-${section.id}-image`,
          sectionGroup: "Custom Section",
          imageType: "section",
          imageTypeLabel: "Custom Section",
          sectionNavKey: section.id,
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
        pushSlot({
          id: `section-${section.id}-gallery-${gIdx}`,
          sectionGroup: "Custom Section",
          imageType: "gallery",
          imageTypeLabel: "Gallery",
          sectionNavKey: section.id,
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
        pushSlot({
          id: `section-${section.id}-item-${itemIdx}`,
          sectionGroup: "Custom Section",
          imageType: "feature",
          imageTypeLabel: "Feature Card",
          sectionNavKey: section.id,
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
    const interactive = content.story.interactive ?? getLearnMoreInteractiveExperience(content.story.slug);
    pushSlot({
      id: "hero-primary",
      sectionGroup: "Hero",
      imageType: "hero",
      imageTypeLabel: "Hero",
      sectionNavKey: "hero",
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
      cmsAssetOverride: hero?.cmsAssetOverride,
    });

    pushCustomSectionsForPlacement("after-hero");

    (content.story.highlights || []).forEach((hl, idx) => {
      pushSlot({
        id: `highlight-${idx}`,
        sectionGroup: "Highlights Carousel",
        imageType: "highlight",
        imageTypeLabel: "Highlight",
        sectionNavKey: "highlights-header",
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
        cmsAssetOverride: hl.image?.cmsAssetOverride,
      });
    });

    const finishShowcase = interactive?.finishShowcase;
    if (finishShowcase?.finishes?.length) {
      const finBg = finishShowcase.tone === "ink" || finishShowcase.tone === "plum" ? "#111113" : "#ffffff";
      finishShowcase.finishes.forEach((fin, fIdx) => {
        if (fin.gallery && fin.gallery.length > 0) {
          fin.gallery.forEach((ang, gIdx) => {
            pushSlot({
              id: `finish-${fIdx}-gal-${gIdx}`,
              sectionGroup: "Finish & Product Gallery",
              imageType: gIdx === 0 ? "finish" : "gallery",
              imageTypeLabel: gIdx === 0 ? "Finish" : "Gallery",
              sectionNavKey: "finish-studio",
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
          pushSlot({
            id: `finish-${fIdx}-primary`,
            sectionGroup: "Finish & Product Gallery",
            imageType: "finish",
            imageTypeLabel: "Finish",
            sectionNavKey: "finish-studio",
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
        if (fin.sizeImages) {
          for (const [sizeKey, sizeAsset] of Object.entries(fin.sizeImages)) {
            if (!sizeAsset?.src) continue;
            pushSlot({
              id: `finish-${fIdx}-size-${sizeKey}`,
              sectionGroup: "Finish & Product Gallery",
              imageType: "finish",
              imageTypeLabel: "Finish",
              sectionNavKey: "finish-studio",
              sectionTitle: `${fin.name} (${sizeKey})`,
              roleLabel: `${fin.name} · ${sizeKey} Size View`,
              url: sizeAsset.src,
              alt: sizeAsset.alt || `${sizeKey} ${content.story.name} ${fin.name}`,
              enabled: finishShowcase.enabled !== false && !content.story.hiddenBlocks?.["finish-showcase"],
              outlineKey: "finish-studio",
              sectionBackground: finBg,
              target: { field: "finishSizeImage", finishIndex: fIdx, sizeKey },
            });
          }
        }
      });
    }

    pushCustomSectionsForPlacement("after-highlights");

    if (content.story.cinematicVideo) {
      pushSlot({
        id: "cinematic-video-poster",
        sectionGroup: "Cinematic Video",
        imageType: "video-poster",
        imageTypeLabel: "Video Poster",
        sectionNavKey: "video",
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

    const featureTabs = interactive?.featureTabs;
    if (featureTabs?.tabs?.length) {
      featureTabs.tabs.forEach((tab, tIdx) => {
        pushSlot({
          id: `feature-tab-${tab.id || tIdx}`,
          sectionGroup: "Feature Tabs",
          imageType: "feature",
          imageTypeLabel: "Feature",
          sectionNavKey: "feature-tabs",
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
          cmsAssetOverride: tab.image?.cmsAssetOverride,
        });
      });
    }

    (content.story.chapters || []).forEach((ch, idx) => {
      if (!ch.image?.src) return;
      pushSlot({
        id: `chapter-${ch.id || idx}`,
        sectionGroup: "Editorial Chapter",
        imageType: "chapter",
        imageTypeLabel: "Chapter",
        sectionNavKey: "chapters-manager",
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
        cmsAssetOverride: ch.image?.cmsAssetOverride,
      });
    });

    const comparison = interactive?.comparison;
    if (comparison?.columns?.length) {
      comparison.columns.forEach((col, cIdx) => {
        if (!col.image) return;
        pushSlot({
          id: `compare-col-${col.slug || cIdx}`,
          sectionGroup: "Comparison Table",
          imageType: "comparison",
          imageTypeLabel: "Comparison",
          sectionNavKey: "comparison",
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

    const curated = interactive?.curatedShowcase;
    if (curated?.items?.length) {
      curated.items.forEach((item, iIdx) => {
        if (!item.fallbackImage) return;
        pushSlot({
          id: `curated-${item.productSlug}-${iIdx}`,
          sectionGroup: "Curated Shelf",
          imageType: "curated",
          imageTypeLabel: "Curated Pick",
          sectionNavKey: "curated-shelf",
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
      pushSlot({
        id: "final-banner-image",
        sectionGroup: "Final Banner",
        imageType: "banner",
        imageTypeLabel: "Final Banner",
        sectionNavKey: "final-image",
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
        cmsAssetOverride: content.story.finalImage?.cmsAssetOverride,
      });
    }

    return slots;
  }

  if (content.kind === "mac-studio") {
    pushSlot({
      id: "mac-studio-hero",
      sectionGroup: "Hero",
      imageType: "hero",
      imageTypeLabel: "Hero",
      sectionNavKey: "hero",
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
      cmsAssetOverride: content.story.image?.cmsAssetOverride,
    });
    (content.story.panels || []).forEach((panel, pIdx) => {
      pushSlot({
        id: `mac-studio-panel-${panel.id || pIdx}`,
        sectionGroup: "Editorial Chapter",
        imageType: "chapter",
        imageTypeLabel: "Chapter",
        sectionNavKey: `panel:${pIdx}`,
        sectionTitle: `${panel.eyebrow}: ${panel.title}`,
        roleLabel: `Panel #${pIdx + 1} Image`,
        url: panel.image?.src || "",
        alt: panel.image?.alt || panel.title,
        enabled: panel.enabled !== false,
        outlineKey: `panel:${pIdx}`,
        sectionBackground: toneToBackgroundHex(panel.tone || "light"),
        target: { field: "macStudioPanelImage", panelIndex: pIdx },
        cmsAssetOverride: panel.image?.cmsAssetOverride,
      });
    });
  } else if (content.kind === "catalog") {
    if (content.story.media?.type === "image") {
      pushSlot({
        id: "catalog-hero",
        sectionGroup: "Hero",
        imageType: "hero",
        imageTypeLabel: "Hero",
        sectionNavKey: "hero",
        sectionTitle: content.story.name,
        roleLabel: "Top Hero Image",
        url: content.story.media.src || "",
        alt: content.story.media.alt || content.story.name,
        enabled: true,
        outlineKey: "hero",
        sectionBackground: content.story.theme === "ink" ? "#000000" : "#f5f5f7",
        target: { field: "heroImage" },
        cmsAssetOverride: content.story.media.cmsAssetOverride,
      });
    }
    (content.story.highlights || []).forEach((hl, idx) => {
      if (hl.media?.src) {
        pushSlot({
          id: `catalog-highlight-${idx}`,
          sectionGroup: "Highlights Carousel",
          imageType: "highlight",
          imageTypeLabel: "Highlight",
          sectionNavKey: `catalog-highlight:${idx}`,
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
      pushSlot({
        id: "catalog-design",
        sectionGroup: "Design & Finishes",
        imageType: "feature",
        imageTypeLabel: "Design",
        sectionNavKey: "catalog-design",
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
      pushSlot({
        id: "catalog-color-story",
        sectionGroup: "Design & Finishes",
        imageType: "finish",
        imageTypeLabel: "Finish",
        sectionNavKey: "catalog-color",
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
      pushSlot({
        id: `catalog-gallery-${idx}`,
        sectionGroup: "Design & Finishes",
        imageType: "gallery",
        imageTypeLabel: "Gallery",
        sectionNavKey: `catalog-gallery:${idx}`,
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

/**
 * Builds the compact Section Navigator list for the selected Learn More page,
 * listing ONLY sections and chapters actually present on the page together with
 * accurate editable image counts per section and child chapter/highlight.
 */
export function extractLearnMoreSectionNav(
  content: LearnMoreContent | null,
  slots: LearnMoreImageSlot[]
): LearnMoreSectionNavItem[] {
  if (!content) return [];
  const countByNav = new Map<string, number>();
  const countByOutline = new Map<string, number>();
  for (const s of slots) {
    countByNav.set(s.sectionNavKey, (countByNav.get(s.sectionNavKey) || 0) + 1);
    countByOutline.set(s.outlineKey, (countByOutline.get(s.outlineKey) || 0) + 1);
  }

  const items: LearnMoreSectionNavItem[] = [];
  const pushCustomSections = (placement: string, fallbackEnd = false) => {
    const handled = new Set(["after-hero", "after-highlights", "after-film", "end"]);
    (content.sections || []).forEach((sec, idx) => {
      const p = sec.placement || "end";
      const match = fallbackEnd ? p === "end" || !handled.has(p) : p === placement;
      if (!match) return;
      items.push({
        navKey: sec.id,
        outlineKey: sec.id,
        label: sec.internalName || sec.title || `Custom Section #${idx + 1}`,
        shortType: "Section",
        imageCount: countByOutline.get(sec.id) || 0,
        enabled: sec.enabled !== false,
      });
    });
  };

  items.push({
    navKey: "hero",
    outlineKey: "hero",
    label: "Hero Stage",
    shortType: "Hero",
    imageCount: countByNav.get("hero") || 0,
    enabled: true,
  });

  if (content.kind === "editorial") {
    const inter = content.story.interactive ?? getLearnMoreInteractiveExperience(content.story.slug);
    const blockOrder: LearnMoreBlockKey[] =
      content.story.blockOrder?.length ? content.story.blockOrder : [...DEFAULT_LEARN_MORE_BLOCK_ORDER];

    pushCustomSections("after-hero");

    for (const blockKey of blockOrder) {
      const hidden = Boolean(content.story.hiddenBlocks?.[blockKey]);
      if (blockKey === "highlights") {
        const hls = content.story.highlights || [];
        if (hls.length > 0 || content.story.highlightsHeader) {
          items.push({
            navKey: "highlights-header",
            outlineKey: "highlights-header",
            label: content.story.highlightsHeader?.title || "Highlights Carousel",
            shortType: "Highlights",
            imageCount: countByNav.get("highlights-header") || 0,
            enabled: !hidden && content.story.highlightsHeader?.enabled !== false,
            children: hls.map((hl, idx) => ({
              outlineKey: `highlight:${idx}`,
              label: hl.label || hl.title || `Highlight #${idx + 1}`,
              imageCount: countByOutline.get(`highlight:${idx}`) || 0,
              enabled: !hidden && hl.enabled !== false,
            })),
          });
        }
      } else if (blockKey === "finish-showcase") {
        if (inter?.finishShowcase?.finishes?.length) {
          items.push({
            navKey: "finish-studio",
            outlineKey: "finish-studio",
            label: inter.finishShowcase.title || "Finish & Product Gallery",
            shortType: "Finishes",
            imageCount: countByNav.get("finish-studio") || 0,
            enabled: !hidden && inter.finishShowcase.enabled !== false,
          });
        }
        pushCustomSections("after-highlights");
      } else if (blockKey === "cinematic-video") {
        if (content.story.cinematicVideo) {
          items.push({
            navKey: "video",
            outlineKey: "video",
            label: content.story.cinematicVideo.headline || "Cinematic Video",
            shortType: "Video",
            imageCount: countByNav.get("video") || 0,
            enabled: !hidden,
          });
        }
        pushCustomSections("after-film");
      } else if (blockKey === "feature-tabs") {
        if (inter?.featureTabs?.tabs?.length) {
          items.push({
            navKey: "feature-tabs",
            outlineKey: "feature-tabs",
            label: inter.featureTabs.title || "Feature Tabs",
            shortType: "Features",
            imageCount: countByNav.get("feature-tabs") || 0,
            enabled: !hidden && inter.featureTabs.enabled !== false,
          });
        }
      } else if (blockKey === "chapters") {
        const chs = content.story.chapters || [];
        if (chs.length > 0) {
          items.push({
            navKey: "chapters-manager",
            outlineKey: "chapters-manager",
            label: `Story Chapters (${chs.length})`,
            shortType: "Chapters",
            imageCount: countByNav.get("chapters-manager") || 0,
            enabled: !hidden,
            children: chs.map((ch, idx) => ({
              outlineKey: `chapter:${idx}`,
              label: `${idx + 1}. ${ch.label || ch.title || `Chapter ${idx + 1}`}`,
              imageCount: countByOutline.get(`chapter:${idx}`) || 0,
              enabled: !hidden && ch.enabled !== false,
            })),
          });
        }
      } else if (blockKey === "comparison") {
        if (inter?.comparison?.columns?.length) {
          items.push({
            navKey: "comparison",
            outlineKey: "comparison",
            label: inter.comparison.title || "Comparison Table",
            shortType: "Compare",
            imageCount: countByNav.get("comparison") || 0,
            enabled: !hidden && inter.comparison.enabled !== false,
          });
        }
        pushCustomSections("end", true);
      } else if (blockKey === "information") {
        if (content.story.information?.items?.length) {
          items.push({
            navKey: "information",
            outlineKey: "information",
            label: content.story.information.title || "Everything to Know",
            shortType: "Specs",
            imageCount: 0,
            enabled: !hidden && content.story.information.enabled !== false,
          });
        }
      } else if (blockKey === "curated-shelf") {
        if (inter?.curatedShowcase?.items?.length) {
          items.push({
            navKey: "curated-shelf",
            outlineKey: "curated-shelf",
            label: inter.curatedShowcase.title || "Curated Product Shelf",
            shortType: "Shelf",
            imageCount: countByNav.get("curated-shelf") || 0,
            enabled: !hidden && inter.curatedShowcase.enabled !== false,
          });
        }
      } else if (blockKey === "assurance") {
        items.push({
          navKey: "assurance",
          outlineKey: "assurance",
          label: content.story.assurance?.title || "Shopping Assurance",
          shortType: "Trust",
          imageCount: 0,
          enabled: !hidden && content.story.assurance?.enabled !== false,
        });
      } else if (blockKey === "final-banner") {
        items.push({
          navKey: "final-image",
          outlineKey: "final-image",
          label: "Final Conversion Banner",
          shortType: "Banner",
          imageCount: countByNav.get("final-image") || 0,
          enabled: !hidden && content.story.finalBanner?.enabled !== false,
        });
      }
    }
    return items;
  }

  if (content.kind === "mac-studio") {
    (content.story.panels || []).forEach((panel, idx) => {
      items.push({
        navKey: `panel:${idx}`,
        outlineKey: `panel:${idx}`,
        label: panel.title || panel.eyebrow || `Panel #${idx + 1}`,
        shortType: "Panel",
        imageCount: countByOutline.get(`panel:${idx}`) || 0,
        enabled: panel.enabled !== false,
      });
    });
  } else if (content.kind === "catalog") {
    (content.story.highlights || []).forEach((hl, idx) => {
      items.push({
        navKey: `catalog-highlight:${idx}`,
        outlineKey: `catalog-highlight:${idx}`,
        label: hl.label || hl.title || `Highlight #${idx + 1}`,
        shortType: "Highlight",
        imageCount: countByOutline.get(`catalog-highlight:${idx}`) || 0,
        enabled: true,
      });
    });
    if (content.story.designMedia?.src) {
      items.push({
        navKey: "catalog-design",
        outlineKey: "catalog-design",
        label: content.story.designTitle || "Design",
        shortType: "Design",
        imageCount: countByOutline.get("catalog-design") || 0,
        enabled: true,
      });
    }
    if (content.story.colorStory?.media?.src) {
      items.push({
        navKey: "catalog-color",
        outlineKey: "catalog-color",
        label: content.story.colorStory.title || "Colors",
        shortType: "Finish",
        imageCount: countByOutline.get("catalog-color") || 0,
        enabled: true,
      });
    }
    (content.story.galleryMedia || []).forEach((g, idx) => {
      items.push({
        navKey: `catalog-gallery:${idx}`,
        outlineKey: `catalog-gallery:${idx}`,
        label: g.alt || `Gallery Photo #${idx + 1}`,
        shortType: "Gallery",
        imageCount: countByOutline.get(`catalog-gallery:${idx}`) || 0,
        enabled: true,
      });
    });
  }

  pushCustomSections("after-hero");
  pushCustomSections("after-highlights");
  pushCustomSections("after-film");
  pushCustomSections("end", true);

  return items;
}
