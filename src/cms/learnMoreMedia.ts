import type { LearnMoreContent } from "./learnMoreRepository";

export interface LearnMoreMediaTarget {
  sectionId?: string;
  field: string;
  itemIndex?: number;
  highlightIndex?: number;
  chapterIndex?: number;
  galleryAppend?: boolean;
  galleryIndex?: number;
}

export interface LearnMoreImageSlot {
  id: string;
  sectionGroup:
    | "Hero"
    | "Highlights Carousel"
    | "Cinematic Video"
    | "Custom Section"
    | "Editorial Chapter"
    | "Final Banner"
    | "Design & Finishes";
  sectionTitle: string;
  roleLabel: string;
  url: string;
  mobileUrl?: string;
  alt: string;
  enabled: boolean;
  outlineKey: string;
  target: LearnMoreMediaTarget;
  mobileTarget?: LearnMoreMediaTarget;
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
      if (content.story.cinematicVideo) {
        if (target.field === "videoPoster") return content.story.cinematicVideo.poster;
        if (target.field === "videoSrc") return content.story.cinematicVideo.src;
        if (target.field === "mobileVideoSrc") return content.story.cinematicVideo.mobileSrc;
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
 * preserving each image's page section, role, alt text, and replacement target.
 */
export function extractAllLearnMoreImages(content: LearnMoreContent | null): LearnMoreImageSlot[] {
  if (!content) return [];
  const slots: LearnMoreImageSlot[] = [];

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
      target: { field: hero?.mediaMode === "video" ? "heroPoster" : "heroImage" },
      mobileTarget: { field: "heroMobileImage" },
    });

    (content.story.highlights || []).forEach((hl, idx) => {
      slots.push({
        id: `highlight-${idx}`,
        sectionGroup: "Highlights Carousel",
        sectionTitle: `${hl.label || `Highlight ${idx + 1}`}: ${hl.title}`,
        roleLabel: `Highlight Card #${idx + 1}`,
        url: hl.image?.src || "",
        mobileUrl: hl.image?.mobileSrc,
        alt: hl.image?.alt || hl.title,
        enabled: true,
        outlineKey: `highlight:${idx}`,
        target: { field: "highlightImage", highlightIndex: idx },
        mobileTarget: { field: "highlightMobileImage", highlightIndex: idx },
      });
    });

    if (content.story.cinematicVideo) {
      slots.push({
        id: "cinematic-video-poster",
        sectionGroup: "Cinematic Video",
        sectionTitle: content.story.cinematicVideo.headline || "Cinematic Video",
        roleLabel: "Video Poster Frame",
        url: content.story.cinematicVideo.poster || "",
        alt: content.story.cinematicVideo.alt || `${content.story.name} film poster`,
        enabled: true,
        outlineKey: "video",
        target: { field: "videoPoster" },
      });
    }
  } else if (content.kind === "mac-studio") {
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
      target: { field: "heroImage" },
      mobileTarget: { field: "heroMobileImage" },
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
        target: { field: "catalogGalleryImage", galleryIndex: idx },
      });
    });
  }

  // Custom CMS sections (appear after Cinematic Video on editorial pages)
  (content.sections || []).forEach((section, sIdx) => {
    const label = section.internalName || section.title || `Custom Section #${sIdx + 1}`;
    if (section.image || section.type !== "gallery") {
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
          target: { sectionId: section.id, field: "image" },
          mobileTarget: { sectionId: section.id, field: "mobileImage" },
        });
      }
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
        target: { sectionId: section.id, field: "itemImage", itemIndex: itemIdx },
      });
    });
  });

  if (content.kind === "editorial") {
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
        enabled: true,
        outlineKey: `chapter:${idx}`,
        target: { field: "chapterImage", chapterIndex: idx },
        mobileTarget: { field: "chapterMobileImage", chapterIndex: idx },
      });
    });

    if (content.story.finalImage?.src) {
      slots.push({
        id: "final-banner-image",
        sectionGroup: "Final Banner",
        sectionTitle: `${content.story.name} Closing Visual`,
        roleLabel: "Final CTA Banner Image",
        url: content.story.finalImage.src,
        mobileUrl: content.story.finalImage.mobileSrc,
        alt: content.story.finalImage.alt || content.story.name,
        enabled: true,
        outlineKey: "final-image",
        target: { field: "finalImage" },
        mobileTarget: { field: "finalMobileImage" },
      });
    }
  }

  return slots;
}
