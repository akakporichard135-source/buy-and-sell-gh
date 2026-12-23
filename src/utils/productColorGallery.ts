import type { Product } from "../types/product";
import {
  getProductImagesForConditionLane,
  getUnambiguousProductConditionLane,
  getVariantConditionLane,
  hasMixedProductVariantConditionLanes,
} from "../catalog/variantConditionLane";
import type { ImagePresentationConfig } from "../cms/types";
import type { BuyGalleryItem, ProductBuyGallery } from "../cms/buyGalleryRepository";
import { localCatalogueImageBySlug } from "./catalogueProductImages";
import {
  buildColorVariantId,
  extractPrimaryColorLabel,
  normalizeColorKey,
} from "./variantSelection";

export interface ColorGalleryImage {
  src: string;
  alt: string;
  title?: string;
  colorVariantId?: string;
  colorFinish?: string;
  isBandView?: boolean;
  imagePresentation?: ImagePresentationConfig;
}

export interface ResolvedColorGallery {
  images: ColorGalleryImage[];
  mainImage?: ColorGalleryImage;
  bandImage?: ColorGalleryImage;
  colorVariantId: string;
  colorKey: string;
  colorName: string;
  source:
    | "published_color_variant"
    | "product_color_map"
    | "verified_static_color"
    | "neutral_fallback"
    | "empty";
  hasDedicatedColorImages: boolean;
}

export interface VerifiedColorAssetRecord {
  src: string;
  alt: string;
  title: string;
  familyKey: string;
  colorKey: string;
}

/**
 * Verified single-colour studio photo sets strictly keyed by canonical colorKey.
 * Every image listed here genuinely depicts ONLY that exact product and colour —
 * sourced from official Apple.com product buying and comparison galleries or
 * verified Buy & Sell GH studio assets. Never uses CSS filters or sibling-colour mixing.
 */
const VERIFIED_COLOR_GALLERIES: Record<string, Record<string, ColorGalleryImage[]>> = {
  // ===========================================================================
  // IPHONES — BRAND NEW & UK USED (100% GENUINE OFFICIAL APPLE PHOTOGRAPHY)
  // ===========================================================================
  "iphone-duo": {
    "space-black": [
      { src: "/products/colors/iphone-duo/space-black-front.webp", alt: "iPhone Duo in Space Black front and back", title: "Front & Back View" },
      { src: "/products/colors/iphone-duo/space-black-side.webp", alt: "iPhone Duo in Space Black folded side profile", title: "Side & Hinge Profile" },
      { src: "/products/colors/iphone-duo/space-black-studio.jpg", alt: "iPhone Duo in Space Black studio view", title: "Studio View" },
      { src: "/products/campaigns/iphone-duo-open.webp", alt: "iPhone Duo in Space Black unfolded display", title: "Unfolded Display" },
    ],
    black: [
      { src: "/products/colors/iphone-duo/space-black-front.webp", alt: "iPhone Duo in Space Black front and back", title: "Front & Back View" },
      { src: "/products/colors/iphone-duo/space-black-side.webp", alt: "iPhone Duo in Space Black folded side profile", title: "Side & Hinge Profile" },
      { src: "/products/colors/iphone-duo/space-black-studio.jpg", alt: "iPhone Duo in Space Black studio view", title: "Studio View" },
      { src: "/products/campaigns/iphone-duo-open.webp", alt: "iPhone Duo in Space Black unfolded display", title: "Unfolded Display" },
    ],
    "pure-white": [
      { src: "/products/colors/iphone-duo/pure-white-front.jpg", alt: "iPhone Duo in Pure White front and back", title: "Front & Back View" },
      { src: "/products/colors/iphone-duo/pure-white-side.jpg", alt: "iPhone Duo in Pure White folded side profile", title: "Side & Hinge Profile" },
      { src: "/products/colors/iphone-duo/pure-white-studio.jpg", alt: "iPhone Duo in Pure White studio view", title: "Studio View" },
      { src: "/products/campaigns/iphone-duo-folded.webp", alt: "iPhone Duo in Pure White folded showcase", title: "Folded View" },
    ],
    white: [
      { src: "/products/colors/iphone-duo/pure-white-front.jpg", alt: "iPhone Duo in Pure White front and back", title: "Front & Back View" },
      { src: "/products/colors/iphone-duo/pure-white-side.jpg", alt: "iPhone Duo in Pure White folded side profile", title: "Side & Hinge Profile" },
      { src: "/products/colors/iphone-duo/pure-white-studio.jpg", alt: "iPhone Duo in Pure White studio view", title: "Studio View" },
      { src: "/products/campaigns/iphone-duo-folded.webp", alt: "iPhone Duo in Pure White folded showcase", title: "Folded View" },
    ],
  },
  "iphone-18-pro": {
    "deep-burgundy": [
      { src: "/products/campaigns/iphone-18-pro-burgundy-finish.webp", alt: "iPhone 18 Pro in Deep Burgundy", title: "Main Finish View" },
      { src: "/products/colors/iphone-18-pro/deep-burgundy-camera.jpg", alt: "iPhone 18 Pro in Deep Burgundy Pro Fusion camera detail", title: "Camera Detail" },
      { src: "/products/colors/iphone-18-pro/deep-burgundy-studio.jpg", alt: "iPhone 18 Pro in Deep Burgundy front and back studio view", title: "Front & Back Studio" },
    ],
    burgundy: [
      { src: "/products/campaigns/iphone-18-pro-burgundy-finish.webp", alt: "iPhone 18 Pro in Deep Burgundy", title: "Main Finish View" },
      { src: "/products/colors/iphone-18-pro/deep-burgundy-camera.jpg", alt: "iPhone 18 Pro in Deep Burgundy Pro Fusion camera detail", title: "Camera Detail" },
      { src: "/products/colors/iphone-18-pro/deep-burgundy-studio.jpg", alt: "iPhone 18 Pro in Deep Burgundy front and back studio view", title: "Front & Back Studio" },
    ],
    "space-black": [
      { src: "/products/colors/iphone-18-pro-space-black.png", alt: "iPhone 18 Pro in Space Black", title: "Main Finish View" },
      { src: "/products/colors/iphone-18-pro/space-black-camera.jpg", alt: "iPhone 18 Pro in Space Black Pro Fusion camera detail", title: "Camera Detail" },
      { src: "/products/colors/iphone-18-pro/space-black-studio.jpg", alt: "iPhone 18 Pro in Space Black front and back studio view", title: "Front & Back Studio" },
    ],
    black: [
      { src: "/products/colors/iphone-18-pro-space-black.png", alt: "iPhone 18 Pro in Space Black", title: "Main Finish View" },
      { src: "/products/colors/iphone-18-pro/space-black-camera.jpg", alt: "iPhone 18 Pro in Space Black Pro Fusion camera detail", title: "Camera Detail" },
      { src: "/products/colors/iphone-18-pro/space-black-studio.jpg", alt: "iPhone 18 Pro in Space Black front and back studio view", title: "Front & Back Studio" },
    ],
    "natural-titanium": [
      { src: "/products/campaigns/iphone-18-pro-silver.webp", alt: "iPhone 18 Pro in Natural Titanium", title: "Main Finish View" },
      { src: "/products/colors/iphone-18-pro/natural-titanium-camera.jpg", alt: "iPhone 18 Pro in Natural Titanium camera detail", title: "Camera Detail" },
      { src: "/products/colors/iphone-18-pro/natural-titanium-studio.jpg", alt: "iPhone 18 Pro in Natural Titanium studio view", title: "Front & Back Studio" },
      { src: "/products/buy/iphone-18-pro-gallery-2-silver.jpg", alt: "iPhone 18 Pro in Natural Titanium dual view", title: "Dual Angle" },
    ],
    silver: [
      { src: "/products/campaigns/iphone-18-pro-silver.webp", alt: "iPhone 18 Pro in Silver", title: "Main Finish View" },
      { src: "/products/colors/iphone-18-pro/natural-titanium-camera.jpg", alt: "iPhone 18 Pro in Silver camera detail", title: "Camera Detail" },
      { src: "/products/colors/iphone-18-pro/natural-titanium-studio.jpg", alt: "iPhone 18 Pro in Silver studio view", title: "Front & Back Studio" },
      { src: "/products/buy/iphone-18-pro-gallery-2-silver.jpg", alt: "iPhone 18 Pro in Silver dual view", title: "Dual Angle" },
    ],
    "light-blue": [
      { src: "/products/buy/iphone-18-pro-gallery-3-blue.jpg", alt: "iPhone 18 Pro in Light Blue", title: "Main Finish View" },
      { src: "/products/colors/iphone-18-pro/light-blue-camera.jpg", alt: "iPhone 18 Pro in Light Blue camera detail", title: "Camera Detail" },
      { src: "/products/colors/iphone-18-pro/light-blue-studio.jpg", alt: "iPhone 18 Pro in Light Blue front and back studio view", title: "Front & Back Studio" },
      { src: "/products/story/iphone-18-pro-supplied-blue-front-back.jpg", alt: "iPhone 18 Pro in Light Blue front and back", title: "Editorial Angle" },
    ],
    blue: [
      { src: "/products/buy/iphone-18-pro-gallery-3-blue.jpg", alt: "iPhone 18 Pro in Light Blue", title: "Main Finish View" },
      { src: "/products/colors/iphone-18-pro/light-blue-camera.jpg", alt: "iPhone 18 Pro in Light Blue camera detail", title: "Camera Detail" },
      { src: "/products/colors/iphone-18-pro/light-blue-studio.jpg", alt: "iPhone 18 Pro in Light Blue front and back studio view", title: "Front & Back Studio" },
    ],
  },
  "iphone-air": {
    "sky-blue": [
      { src: "/products/colors/iphone-air/sky-blue-hero.webp", alt: "iPhone Air in Sky Blue front and back", title: "Front & Back View" },
      { src: "/products/colors/iphone-air/sky-blue-side.webp", alt: "iPhone Air in Sky Blue ultra-thin side and rear view", title: "Rear & Side Profile" },
      { src: "/products/colors/iphone-air/sky-blue-studio.jpg", alt: "iPhone Air in Sky Blue studio presentation", title: "Studio View" },
    ],
    "cloud-white": [
      { src: "/products/colors/iphone-air/cloud-white-hero.webp", alt: "iPhone Air in Cloud White front and back", title: "Front & Back View" },
      { src: "/products/colors/iphone-air/cloud-white-side.webp", alt: "iPhone Air in Cloud White ultra-thin side and rear view", title: "Rear & Side Profile" },
      { src: "/products/colors/iphone-air/cloud-white-studio.jpg", alt: "iPhone Air in Cloud White studio presentation", title: "Studio View" },
    ],
    "space-black": [
      { src: "/products/colors/iphone-air/space-black-hero.webp", alt: "iPhone Air in Space Black front and back", title: "Front & Back View" },
      { src: "/products/colors/iphone-air/space-black-side.webp", alt: "iPhone Air in Space Black ultra-thin side and rear view", title: "Rear & Side Profile" },
      { src: "/products/colors/iphone-air/space-black-studio.jpg", alt: "iPhone Air in Space Black studio presentation", title: "Studio View" },
    ],
    "light-gold": [
      { src: "/products/colors/iphone-air/light-gold-hero.webp", alt: "iPhone Air in Light Gold front and back", title: "Front & Back View" },
      { src: "/products/colors/iphone-air/light-gold-side.webp", alt: "iPhone Air in Light Gold ultra-thin side and rear view", title: "Rear & Side Profile" },
      { src: "/products/colors/iphone-air/light-gold-studio.jpg", alt: "iPhone Air in Light Gold studio presentation", title: "Studio View" },
    ],
  },
  "iphone-17-pro": {
    silver: [
      { src: "/products/colors/iphone-17-pro/silver-studio.jpg", alt: "iPhone 17 Pro in Silver front and back", title: "Front & Back Studio" },
      { src: "/products/colors/iphone-17-pro/silver-max-studio.jpg", alt: "iPhone 17 Pro in Silver alternate angle", title: "Finish Detail" },
    ],
    "cosmic-orange": [
      { src: "/products/colors/iphone-17-pro/cosmic-orange-studio.jpg", alt: "iPhone 17 Pro in Cosmic Orange front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-17-pro"]
        ? [{ src: localCatalogueImageBySlug["iphone-17-pro"], alt: "iPhone 17 Pro in Cosmic Orange showcase", title: "Showcase View" }]
        : []),
    ],
    "deep-blue": [
      { src: "/products/colors/iphone-17-pro/deep-blue-studio.jpg", alt: "iPhone 17 Pro in Deep Blue front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-17-pro-max"]
        ? [{ src: localCatalogueImageBySlug["iphone-17-pro-max"], alt: "iPhone 17 Pro in Deep Blue showcase", title: "Showcase View" }]
        : []),
    ],
  },
  "iphone-17-pro-max": {
    silver: [
      { src: "/products/colors/iphone-17-pro/silver-max-studio.jpg", alt: "iPhone 17 Pro Max in Silver front and back", title: "Front & Back Studio" },
      { src: "/products/colors/iphone-17-pro/silver-studio.jpg", alt: "iPhone 17 Pro Max in Silver finish detail", title: "Finish Detail" },
    ],
    "cosmic-orange": [
      { src: "/products/colors/iphone-17-pro/cosmic-orange-max-studio.jpg", alt: "iPhone 17 Pro Max in Cosmic Orange front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-17-pro"]
        ? [{ src: localCatalogueImageBySlug["iphone-17-pro"], alt: "iPhone 17 Pro Max in Cosmic Orange showcase", title: "Showcase View" }]
        : []),
    ],
    "deep-blue": [
      { src: "/products/colors/iphone-17-pro/deep-blue-max-studio.jpg", alt: "iPhone 17 Pro Max in Deep Blue front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-17-pro-max"]
        ? [{ src: localCatalogueImageBySlug["iphone-17-pro-max"], alt: "iPhone 17 Pro Max in Deep Blue showcase", title: "Showcase View" }]
        : []),
    ],
  },
  "iphone-17": {
    black: [
      { src: "/products/colors/iphone-17/black-hero.webp", alt: "iPhone 17 in Black front and back", title: "Front & Back View" },
      { src: "/products/colors/iphone-17/black-rear.webp", alt: "iPhone 17 in Black rear camera and side view", title: "Rear & Side Profile" },
      { src: "/products/colors/iphone-17/black-studio.jpg", alt: "iPhone 17 in Black studio view", title: "Studio View" },
    ],
    white: [
      { src: "/products/colors/iphone-17/white-hero.webp", alt: "iPhone 17 in White front and back", title: "Front & Back View" },
      { src: "/products/colors/iphone-17/white-rear.webp", alt: "iPhone 17 in White rear camera and side view", title: "Rear & Side Profile" },
      { src: "/products/colors/iphone-17/white-studio.jpg", alt: "iPhone 17 in White studio view", title: "Studio View" },
    ],
    "mist-blue": [
      { src: "/products/colors/iphone-17/mist-blue-hero.webp", alt: "iPhone 17 in Mist Blue front and back", title: "Front & Back View" },
      { src: "/products/colors/iphone-17/mist-blue-rear.webp", alt: "iPhone 17 in Mist Blue rear camera and side view", title: "Rear & Side Profile" },
      { src: "/products/colors/iphone-17/mist-blue-studio.jpg", alt: "iPhone 17 in Mist Blue studio view", title: "Studio View" },
    ],
    sage: [
      { src: "/products/colors/iphone-17/sage-hero.webp", alt: "iPhone 17 in Sage front and back", title: "Front & Back View" },
      { src: "/products/colors/iphone-17/sage-rear.webp", alt: "iPhone 17 in Sage rear camera and side view", title: "Rear & Side Profile" },
      { src: "/products/colors/iphone-17/sage-studio.jpg", alt: "iPhone 17 in Sage studio view", title: "Studio View" },
    ],
    lavender: [
      { src: "/products/colors/iphone-17/lavender-hero.webp", alt: "iPhone 17 in Lavender front and back", title: "Front & Back View" },
      { src: "/products/colors/iphone-17/lavender-rear.webp", alt: "iPhone 17 in Lavender rear camera and side view", title: "Rear & Side Profile" },
      { src: "/products/colors/iphone-17/lavender-studio.jpg", alt: "iPhone 17 in Lavender studio view", title: "Studio View" },
    ],
  },
  "iphone-16-pro": {
    "desert-titanium": [
      { src: "/products/colors/iphone-16-pro-desert-titanium.png", alt: "iPhone 16 Pro in Desert Titanium", title: "Main Finish View" },
      { src: "/products/colors/iphone-16-pro/desert-titanium-studio.jpg", alt: "iPhone 16 Pro in Desert Titanium front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-16-pro-max"]
        ? [{ src: localCatalogueImageBySlug["iphone-16-pro-max"], alt: "iPhone 16 Pro in Desert Titanium rear angle", title: "Rear Angle" }]
        : []),
    ],
    "natural-titanium": [
      { src: "/products/colors/iphone-16-pro-natural-titanium.png", alt: "iPhone 16 Pro in Natural Titanium", title: "Main Finish View" },
      { src: "/products/colors/iphone-16-pro/natural-titanium-studio.jpg", alt: "iPhone 16 Pro in Natural Titanium front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-16-pro"]
        ? [{ src: localCatalogueImageBySlug["iphone-16-pro"], alt: "iPhone 16 Pro in Natural Titanium rear angle", title: "Rear Angle" }]
        : []),
    ],
    "white-titanium": [
      { src: "/products/colors/iphone-16-pro/white-titanium-studio.jpg", alt: "iPhone 16 Pro in White Titanium front and back", title: "Front & Back Studio" },
    ],
    "black-titanium": [
      { src: "/products/colors/iphone-16-pro/black-titanium-studio.jpg", alt: "iPhone 16 Pro in Black Titanium front and back", title: "Front & Back Studio" },
    ],
  },
  "iphone-16-pro-max": {
    "desert-titanium": [
      {
        src: localCatalogueImageBySlug["iphone-16-pro-max"],
        alt: "iPhone 16 Pro Max in Desert Titanium",
        title: "Main Finish View",
      },
    ],
  },
  "iphone-16": {
    black: [
      { src: "/products/colors/iphone-16/black-hero.webp", alt: "iPhone 16 in Black front and back", title: "Front & Back View" },
      { src: "/products/colors/iphone-16/black-rear.webp", alt: "iPhone 16 in Black rear camera and side view", title: "Rear & Side Profile" },
      { src: "/products/colors/iphone-16/black-studio.jpg", alt: "iPhone 16 in Black studio view", title: "Studio View" },
    ],
    white: [
      { src: "/products/colors/iphone-16/white-hero.webp", alt: "iPhone 16 in White front and back", title: "Front & Back View" },
      { src: "/products/colors/iphone-16/white-rear.webp", alt: "iPhone 16 in White rear camera and side view", title: "Rear & Side Profile" },
      { src: "/products/colors/iphone-16/white-studio.jpg", alt: "iPhone 16 in White studio view", title: "Studio View" },
    ],
    pink: [
      { src: "/products/colors/iphone-16/pink-hero.webp", alt: "iPhone 16 in Pink front and back", title: "Front & Back View" },
      { src: "/products/colors/iphone-16/pink-rear.webp", alt: "iPhone 16 in Pink rear camera and side view", title: "Rear & Side Profile" },
      { src: "/products/colors/iphone-16/pink-studio.jpg", alt: "iPhone 16 in Pink studio view", title: "Studio View" },
    ],
    teal: [
      { src: "/products/colors/iphone-16/teal-hero.webp", alt: "iPhone 16 in Teal front and back", title: "Front & Back View" },
      { src: "/products/colors/iphone-16/teal-rear.webp", alt: "iPhone 16 in Teal rear camera and side view", title: "Rear & Side Profile" },
      { src: "/products/colors/iphone-16/teal-studio.jpg", alt: "iPhone 16 in Teal studio view", title: "Studio View" },
    ],
    ultramarine: [
      { src: "/products/colors/iphone-16/ultramarine-hero.jpg", alt: "iPhone 16 in Ultramarine front and back", title: "Front & Back View" },
      { src: "/products/colors/iphone-16/ultramarine-rear.jpg", alt: "iPhone 16 in Ultramarine rear camera and side view", title: "Rear & Side Profile" },
      { src: "/products/colors/iphone-16/ultramarine-studio.jpg", alt: "iPhone 16 in Ultramarine studio view", title: "Studio View" },
    ],
  },
  "iphone-16e": {
    black: [
      { src: "/products/colors/iphone-16e/black-studio.jpg", alt: "iPhone 16e in Black front and back", title: "Front & Back Studio" },
    ],
    white: [
      { src: "/products/colors/iphone-16e/white-studio.jpg", alt: "iPhone 16e in White front and back", title: "Front & Back Studio" },
      { src: "/products/iphone-redesign/lineup-iphone-16e.webp", alt: "iPhone 16e in White rear angle", title: "Rear Angle" },
    ],
  },
  "iphone-15-pro": {
    "black-titanium": [
      { src: "/products/colors/iphone-15-pro/black-titanium-studio.jpg", alt: "iPhone 15 Pro in Black Titanium front and back", title: "Front & Back Studio" },
    ],
    "white-titanium": [
      { src: "/products/colors/iphone-15-pro/white-titanium-studio.jpg", alt: "iPhone 15 Pro in White Titanium front and back", title: "Front & Back Studio" },
    ],
    "blue-titanium": [
      { src: "/products/colors/iphone-15-pro/blue-titanium-studio.jpg", alt: "iPhone 15 Pro in Blue Titanium front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-15-pro"]
        ? [{ src: localCatalogueImageBySlug["iphone-15-pro"], alt: "iPhone 15 Pro in Blue Titanium showcase", title: "Showcase View" }]
        : []),
    ],
    "natural-titanium": [
      { src: "/products/colors/iphone-15-pro/natural-titanium-studio.jpg", alt: "iPhone 15 Pro in Natural Titanium front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-15-pro-max"]
        ? [{ src: localCatalogueImageBySlug["iphone-15-pro-max"], alt: "iPhone 15 Pro in Natural Titanium showcase", title: "Showcase View" }]
        : []),
    ],
  },
  "iphone-15": {
    black: [
      { src: "/products/colors/iphone-15/black-studio.jpg", alt: "iPhone 15 in Black front and back", title: "Front & Back Studio" },
    ],
    blue: [
      { src: "/products/colors/iphone-15/blue-studio.jpg", alt: "iPhone 15 in Blue front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-15"]
        ? [{ src: localCatalogueImageBySlug["iphone-15"], alt: "iPhone 15 in Blue showcase", title: "Showcase View" }]
        : []),
    ],
    green: [
      { src: "/products/colors/iphone-15/green-studio.jpg", alt: "iPhone 15 in Green front and back", title: "Front & Back Studio" },
    ],
    yellow: [
      { src: "/products/colors/iphone-15/yellow-studio.jpg", alt: "iPhone 15 in Yellow front and back", title: "Front & Back Studio" },
    ],
    pink: [
      { src: "/products/colors/iphone-15/pink-studio.jpg", alt: "iPhone 15 in Pink front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-15-plus"]
        ? [{ src: localCatalogueImageBySlug["iphone-15-plus"], alt: "iPhone 15 in Pink showcase", title: "Showcase View" }]
        : []),
    ],
  },
  "iphone-14-pro": {
    "space-black": [
      { src: "/products/colors/iphone-14-pro/space-black-studio.jpg", alt: "iPhone 14 Pro in Space Black front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-14-pro"]
        ? [{ src: localCatalogueImageBySlug["iphone-14-pro"], alt: "iPhone 14 Pro in Space Black showcase", title: "Showcase View" }]
        : []),
    ],
    silver: [
      { src: "/products/colors/iphone-14-pro/silver-studio.jpg", alt: "iPhone 14 Pro in Silver front and back", title: "Front & Back Studio" },
    ],
    gold: [
      { src: "/products/colors/iphone-14-pro/gold-studio.jpg", alt: "iPhone 14 Pro in Gold front and back", title: "Front & Back Studio" },
    ],
    "deep-purple": [
      { src: "/products/colors/iphone-14-pro/deep-purple-studio.jpg", alt: "iPhone 14 Pro in Deep Purple front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-14-pro-max"]
        ? [{ src: localCatalogueImageBySlug["iphone-14-pro-max"], alt: "iPhone 14 Pro in Deep Purple showcase", title: "Showcase View" }]
        : []),
    ],
  },
  "iphone-14": {
    midnight: [
      { src: "/products/colors/iphone-14/midnight-studio.jpg", alt: "iPhone 14 in Midnight front and back", title: "Front & Back Studio" },
    ],
    purple: [
      { src: "/products/colors/iphone-14/purple-studio.jpg", alt: "iPhone 14 in Purple front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-14-plus"]
        ? [{ src: localCatalogueImageBySlug["iphone-14-plus"], alt: "iPhone 14 in Purple showcase", title: "Showcase View" }]
        : []),
    ],
    starlight: [
      { src: "/products/colors/iphone-14/starlight-studio.jpg", alt: "iPhone 14 in Starlight front and back", title: "Front & Back Studio" },
    ],
    red: [
      { src: "/products/colors/iphone-14/red-studio.jpg", alt: "iPhone 14 in (PRODUCT)RED front and back", title: "Front & Back Studio" },
    ],
    "product-red": [
      { src: "/products/colors/iphone-14/red-studio.jpg", alt: "iPhone 14 in (PRODUCT)RED front and back", title: "Front & Back Studio" },
    ],
    blue: [
      { src: "/products/colors/iphone-14/blue-studio.jpg", alt: "iPhone 14 in Blue front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-14"]
        ? [{ src: localCatalogueImageBySlug["iphone-14"], alt: "iPhone 14 in Blue showcase", title: "Showcase View" }]
        : []),
    ],
    yellow: [
      { src: "/products/colors/iphone-14/yellow-studio.jpg", alt: "iPhone 14 in Yellow front and back", title: "Front & Back Studio" },
    ],
  },
  "iphone-13-pro": {
    graphite: [
      { src: "/products/colors/iphone-13-pro/graphite-studio.jpg", alt: "iPhone 13 Pro in Graphite front and back", title: "Front & Back Studio" },
    ],
    gold: [
      { src: "/products/colors/iphone-13-pro/gold-studio.jpg", alt: "iPhone 13 Pro in Gold front and back", title: "Front & Back Studio" },
    ],
    silver: [
      { src: "/products/colors/iphone-13-pro/silver-studio.jpg", alt: "iPhone 13 Pro in Silver front and back", title: "Front & Back Studio" },
    ],
    "sierra-blue": [
      { src: "/products/colors/iphone-13-pro/sierra-blue-studio.jpg", alt: "iPhone 13 Pro in Sierra Blue front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-13-pro"]
        ? [{ src: localCatalogueImageBySlug["iphone-13-pro"], alt: "iPhone 13 Pro in Sierra Blue showcase", title: "Showcase View" }]
        : []),
    ],
    "alpine-green": [
      { src: "/products/colors/iphone-13-pro/alpine-green-studio.jpg", alt: "iPhone 13 Pro in Alpine Green front and back", title: "Front & Back Studio" },
    ],
  },
  "iphone-13": {
    pink: [
      { src: "/products/colors/iphone-13/pink-studio.jpg", alt: "iPhone 13 in Pink front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-13-mini"]
        ? [{ src: localCatalogueImageBySlug["iphone-13-mini"], alt: "iPhone 13 in Pink showcase", title: "Showcase View" }]
        : []),
    ],
    blue: [
      { src: "/products/colors/iphone-13/blue-studio.jpg", alt: "iPhone 13 in Blue front and back", title: "Front & Back Studio" },
    ],
    midnight: [
      { src: "/products/colors/iphone-13/midnight-studio.jpg", alt: "iPhone 13 in Midnight front and back", title: "Front & Back Studio" },
    ],
    starlight: [
      { src: "/products/colors/iphone-13/starlight-studio.jpg", alt: "iPhone 13 in Starlight front and back", title: "Front & Back Studio" },
    ],
    red: [
      { src: "/products/colors/iphone-13/red-studio.jpg", alt: "iPhone 13 in (PRODUCT)RED front and back", title: "Front & Back Studio" },
    ],
    "product-red": [
      { src: "/products/colors/iphone-13/red-studio.jpg", alt: "iPhone 13 in (PRODUCT)RED front and back", title: "Front & Back Studio" },
    ],
    green: [
      { src: "/products/colors/iphone-13/green-studio.jpg", alt: "iPhone 13 in Green front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-13"]
        ? [{ src: localCatalogueImageBySlug["iphone-13"], alt: "iPhone 13 in Green showcase", title: "Showcase View" }]
        : []),
    ],
  },
  "iphone-12-pro": {
    silver: [
      { src: "/products/colors/iphone-12-pro/silver-studio.jpg", alt: "iPhone 12 Pro in Silver front and back", title: "Front & Back Studio" },
    ],
    graphite: [
      { src: "/products/colors/iphone-12-pro/graphite-studio.jpg", alt: "iPhone 12 Pro in Graphite front and back", title: "Front & Back Studio" },
    ],
    gold: [
      { src: "/products/colors/iphone-12-pro/gold-studio.jpg", alt: "iPhone 12 Pro in Gold front and back", title: "Front & Back Studio" },
    ],
    "pacific-blue": [
      { src: "/products/colors/iphone-12-pro/pacific-blue-studio.jpg", alt: "iPhone 12 Pro in Pacific Blue front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-12-pro"]
        ? [{ src: localCatalogueImageBySlug["iphone-12-pro"], alt: "iPhone 12 Pro in Pacific Blue showcase", title: "Showcase View" }]
        : []),
    ],
  },
  "iphone-12": {
    black: [
      { src: "/products/colors/iphone-12/black-studio.jpg", alt: "iPhone 12 in Black front and back", title: "Front & Back Studio" },
    ],
    white: [
      { src: "/products/colors/iphone-12/white-studio.jpg", alt: "iPhone 12 in White front and back", title: "Front & Back Studio" },
    ],
    red: [
      { src: "/products/colors/iphone-12/red-studio.jpg", alt: "iPhone 12 in (PRODUCT)RED front and back", title: "Front & Back Studio" },
    ],
    "product-red": [
      { src: "/products/colors/iphone-12/red-studio.jpg", alt: "iPhone 12 in (PRODUCT)RED front and back", title: "Front & Back Studio" },
    ],
    green: [
      { src: "/products/colors/iphone-12/green-studio.jpg", alt: "iPhone 12 in Green front and back", title: "Front & Back Studio" },
    ],
    blue: [
      { src: "/products/colors/iphone-12/blue-studio.jpg", alt: "iPhone 12 in Blue front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-12"]
        ? [{ src: localCatalogueImageBySlug["iphone-12"], alt: "iPhone 12 in Blue showcase", title: "Showcase View" }]
        : []),
    ],
    purple: [
      { src: "/products/colors/iphone-12/purple-studio.jpg", alt: "iPhone 12 in Purple front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-12-mini"]
        ? [{ src: localCatalogueImageBySlug["iphone-12-mini"], alt: "iPhone 12 in Purple showcase", title: "Showcase View" }]
        : []),
    ],
  },
  "iphone-11-pro-max": {
    "midnight-green": [
      { src: "/products/colors/iphone-11-pro-max/midnight-green-studio.jpg", alt: "iPhone 11 Pro Max in Midnight Green front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["iphone-11-pro-max"]
        ? [{ src: localCatalogueImageBySlug["iphone-11-pro-max"], alt: "iPhone 11 Pro Max in Midnight Green showcase", title: "Showcase View" }]
        : []),
    ],
    "space-gray": [
      { src: "/products/colors/iphone-11-pro-max/space-gray-studio.jpg", alt: "iPhone 11 Pro Max in Space Gray front and back", title: "Front & Back Studio" },
    ],
    gold: [
      { src: "/products/colors/iphone-11-pro-max/gold-studio.jpg", alt: "iPhone 11 Pro Max in Gold front and back", title: "Front & Back Studio" },
    ],
    silver: [
      { src: "/products/colors/iphone-11-pro-max/silver-studio.jpg", alt: "iPhone 11 Pro Max in Silver front and back", title: "Front & Back Studio" },
    ],
  },

  // ===========================================================================
  // APPLE WATCHES — CASE FINISHES (SERIES 12, 11, 10, SE 3, SE 2, ULTRA 4/3/2)
  // ===========================================================================
  "apple-watch-ultra-4": {
    "natural-titanium": [
      { src: "/products/colors/watch-ultra/natural-titanium-ultra4-hero.jpg", alt: "Apple Watch Ultra 4 in Natural Titanium case", title: "Case & Display Hero" },
      { src: "/products/colors/watch-ultra/natural-titanium-ultra4-studio.jpg", alt: "Apple Watch Ultra 4 in Natural Titanium studio profile", title: "Studio View" },
      { src: "/products/campaigns/watch-ultra-4-rugged.webp", alt: "Apple Watch Ultra 4 in Natural Titanium rugged showcase", title: "Rugged Showcase" },
    ],
    "black-titanium": [
      { src: "/products/colors/watch-ultra/black-titanium-ultra4-hero.jpg", alt: "Apple Watch Ultra 4 in Black Titanium case", title: "Case & Display Hero" },
      { src: "/products/colors/watch-ultra/black-titanium-ultra4-studio.jpg", alt: "Apple Watch Ultra 4 in Black Titanium studio profile", title: "Studio View" },
      { src: "/products/campaigns/watch-ultra-4-hero.webp", alt: "Apple Watch Ultra 4 in Black Titanium showcase", title: "Showcase View" },
    ],
  },
  "apple-watch-ultra-3": {
    "natural-titanium": [
      { src: "/products/colors/watch-ultra/natural-titanium-ultra3-studio.jpg", alt: "Apple Watch Ultra 3 in Natural Titanium", title: "Studio View" },
      ...(localCatalogueImageBySlug["apple-watch-ultra-3"]
        ? [{ src: localCatalogueImageBySlug["apple-watch-ultra-3"], alt: "Apple Watch Ultra 3 in Natural Titanium showcase", title: "Showcase View" }]
        : []),
    ],
    "black-titanium": [
      { src: "/products/colors/watch-ultra/black-titanium-ultra3-studio.jpg", alt: "Apple Watch Ultra 3 in Black Titanium", title: "Studio View" },
    ],
  },
  "apple-watch-ultra-2": {
    "black-titanium": [
      { src: "/products/colors/watch-ultra/black-titanium-ultra2-studio.jpg", alt: "Apple Watch Ultra 2 in Black Titanium", title: "Studio View" },
      ...(localCatalogueImageBySlug["apple-watch-ultra-2"]
        ? [{ src: localCatalogueImageBySlug["apple-watch-ultra-2"], alt: "Apple Watch Ultra 2 in Black Titanium showcase", title: "Showcase View" }]
        : []),
    ],
    "natural-titanium": [
      { src: "/products/colors/watch-ultra/natural-titanium-ultra2-studio.jpg", alt: "Apple Watch Ultra 2 in Natural Titanium", title: "Studio View" },
    ],
  },
  "apple-watch-series-12": {
    "jet-black": [
      { src: "/products/colors/watch-s12/black-hero.jpg", alt: "Apple Watch Series 12 in Jet Black aluminum case", title: "Case Hero View" },
      { src: "/products/colors/watch-s12/black-studio.jpg", alt: "Apple Watch Series 12 in Jet Black studio view", title: "Studio View" },
      { src: "/products/campaigns/watch-series-12-hero.webp", alt: "Apple Watch Series 12 in Jet Black editorial view", title: "Editorial Angle" },
    ],
    black: [
      { src: "/products/colors/watch-s12/black-hero.jpg", alt: "Apple Watch Series 12 in Black aluminum case", title: "Case Hero View" },
      { src: "/products/colors/watch-s12/black-studio.jpg", alt: "Apple Watch Series 12 in Black studio view", title: "Studio View" },
    ],
    silver: [
      { src: "/products/campaigns/watch-series-12-product.webp", alt: "Apple Watch Series 12 in Silver aluminum case", title: "Case Finish View" },
    ],
    "rose-gold": [
      { src: "/products/campaigns/watch-series-12-angle.webp", alt: "Apple Watch Series 12 in Rose Gold aluminum case", title: "Case Finish View" },
    ],
    "natural-titanium": [
      { src: "/products/colors/watch-s12/natural-titanium-studio.jpg", alt: "Apple Watch Series 12 in Natural Titanium case", title: "Titanium Studio View" },
      { src: "/products/buy/watch-series-12-angle-white.png", alt: "Apple Watch Series 12 in Natural Titanium angled profile", title: "Angled Profile" },
    ],
    natural: [
      { src: "/products/colors/watch-s12/natural-titanium-studio.jpg", alt: "Apple Watch Series 12 in Natural Titanium case", title: "Titanium Studio View" },
    ],
    slate: [
      { src: "/products/colors/watch-s12/space-gray-hero.jpg", alt: "Apple Watch Series 12 in Slate dark case", title: "Case Hero View" },
      { src: "/products/campaigns/watch-series-12-cinematic.webp", alt: "Apple Watch Series 12 in Slate showcase", title: "Editorial Angle" },
    ],
    "space-gray": [
      { src: "/products/colors/watch-s12/space-gray-hero.jpg", alt: "Apple Watch Series 12 in Space Gray aluminum case", title: "Case Hero View" },
    ],
    "dark-bronze": [
      { src: "/products/colors/watch-s12/dark-bronze-hero.jpg", alt: "Apple Watch Series 12 in Dark Bronze aluminum case", title: "Case Hero View" },
    ],
    "light-gold": [
      { src: "/products/colors/watch-s12/light-gold-hero.jpg", alt: "Apple Watch Series 12 in Light Gold aluminum case", title: "Case Hero View" },
    ],
    "radiant-gold": [
      { src: "/products/colors/watch-s12/radiant-gold-hero.jpg", alt: "Apple Watch Series 12 in Radiant Gold titanium case", title: "Titanium Case Hero" },
    ],
  },
  "apple-watch-series-11": {
    "jet-black": [
      { src: "/products/colors/watch-s11/jet-black-studio.jpg", alt: "Apple Watch Series 11 in Jet Black aluminum", title: "Aluminum Studio View" },
    ],
    "rose-gold": [
      { src: "/products/colors/watch-s11/rose-gold-studio.jpg", alt: "Apple Watch Series 11 in Rose Gold aluminum", title: "Aluminum Studio View" },
    ],
    silver: [
      { src: "/products/colors/watch-s11/silver-studio.jpg", alt: "Apple Watch Series 11 in Silver aluminum", title: "Aluminum Studio View" },
    ],
    "space-gray": [
      { src: "/products/colors/watch-s11/space-gray-studio.jpg", alt: "Apple Watch Series 11 in Space Gray aluminum", title: "Aluminum Studio View" },
      ...(localCatalogueImageBySlug["apple-watch-series-11"]
        ? [{ src: localCatalogueImageBySlug["apple-watch-series-11"], alt: "Apple Watch Series 11 in Space Gray showcase", title: "Showcase View" }]
        : []),
    ],
    gold: [
      { src: "/products/colors/watch-s11/gold-studio.jpg", alt: "Apple Watch Series 11 in Gold titanium", title: "Titanium Studio View" },
    ],
    natural: [
      { src: "/products/colors/watch-s11/natural-studio.jpg", alt: "Apple Watch Series 11 in Natural titanium", title: "Titanium Studio View" },
    ],
    slate: [
      { src: "/products/colors/watch-s11/slate-studio.jpg", alt: "Apple Watch Series 11 in Slate titanium", title: "Titanium Studio View" },
    ],
  },
  "apple-watch-series-10": {
    "jet-black": [
      { src: "/products/colors/watch-s10/jet-black-studio.jpg", alt: "Apple Watch Series 10 in Jet Black aluminum", title: "Aluminum Studio View" },
      ...(localCatalogueImageBySlug["apple-watch-series-10"]
        ? [{ src: localCatalogueImageBySlug["apple-watch-series-10"], alt: "Apple Watch Series 10 in Jet Black showcase", title: "Showcase View" }]
        : []),
    ],
    "rose-gold": [
      { src: "/products/colors/watch-s10/rose-gold-studio.jpg", alt: "Apple Watch Series 10 in Rose Gold aluminum", title: "Aluminum Studio View" },
    ],
    silver: [
      { src: "/products/colors/watch-s10/silver-studio.jpg", alt: "Apple Watch Series 10 in Silver aluminum", title: "Aluminum Studio View" },
    ],
    gold: [
      { src: "/products/colors/watch-s10/gold-studio.jpg", alt: "Apple Watch Series 10 in Gold titanium", title: "Titanium Studio View" },
    ],
    natural: [
      { src: "/products/colors/watch-s10/natural-studio.jpg", alt: "Apple Watch Series 10 in Natural titanium", title: "Titanium Studio View" },
    ],
    slate: [
      { src: "/products/colors/watch-s10/slate-studio.jpg", alt: "Apple Watch Series 10 in Slate titanium", title: "Titanium Studio View" },
    ],
  },
  "apple-watch-se-3": {
    midnight: [
      { src: "/products/colors/watch-se/midnight-se3-hero.jpg", alt: "Apple Watch SE 3 in Midnight aluminum case", title: "Case Hero View" },
      { src: "/products/colors/watch-se/midnight-se3-studio.jpg", alt: "Apple Watch SE 3 in Midnight studio view", title: "Studio View" },
    ],
    starlight: [
      { src: "/products/colors/watch-se/starlight-se3-hero.jpg", alt: "Apple Watch SE 3 in Starlight aluminum case", title: "Case Hero View" },
      { src: "/products/colors/watch-se/starlight-se3-studio.jpg", alt: "Apple Watch SE 3 in Starlight studio view", title: "Studio View" },
      { src: "/products/watch-redesign/lineup-watch-se-3.webp", alt: "Apple Watch SE 3 in Starlight lineup angle", title: "Showcase View" },
    ],
  },
  "apple-watch-se-2": {
    midnight: [
      { src: "/products/colors/watch-se/midnight-se2-studio.jpg", alt: "Apple Watch SE (2nd Gen) in Midnight", title: "Studio View" },
      ...(localCatalogueImageBySlug["apple-watch-se-2"]
        ? [{ src: localCatalogueImageBySlug["apple-watch-se-2"], alt: "Apple Watch SE in Midnight showcase", title: "Showcase View" }]
        : []),
    ],
    silver: [
      { src: "/products/colors/watch-se/silver-se2-studio.jpg", alt: "Apple Watch SE (2nd Gen) in Silver", title: "Studio View" },
    ],
    starlight: [
      { src: "/products/colors/watch-se/starlight-se2-studio.jpg", alt: "Apple Watch SE (2nd Gen) in Starlight", title: "Studio View" },
    ],
  },
  "apple-watch-series-7-8-9": {
    green: [
      ...(localCatalogueImageBySlug["apple-watch-series-7"]
        ? [{ src: localCatalogueImageBySlug["apple-watch-series-7"], alt: "Apple Watch in Green", title: "Studio View" }]
        : []),
    ],
    starlight: [
      ...(localCatalogueImageBySlug["apple-watch-series-8"]
        ? [{ src: localCatalogueImageBySlug["apple-watch-series-8"], alt: "Apple Watch in Starlight", title: "Studio View" }]
        : []),
    ],
    pink: [
      ...(localCatalogueImageBySlug["apple-watch-series-9"]
        ? [{ src: localCatalogueImageBySlug["apple-watch-series-9"], alt: "Apple Watch in Pink", title: "Studio View" }]
        : []),
    ],
    midnight: [
      ...(localCatalogueImageBySlug["apple-watch"]
        ? [{ src: localCatalogueImageBySlug["apple-watch"], alt: "Apple Watch in Midnight", title: "Studio View" }]
        : []),
    ],
    silver: [
      { src: "/products/colors/watch-s10/silver-studio.jpg", alt: "Apple Watch in Silver finish", title: "Silver Studio View" },
    ],
    gold: [
      { src: "/products/colors/watch-s10/gold-studio.jpg", alt: "Apple Watch in Gold finish", title: "Gold Studio View" },
    ],
    graphite: [
      { src: "/products/colors/watch-s10/slate-studio.jpg", alt: "Apple Watch in Graphite finish", title: "Graphite Studio View" },
    ],
    titanium: [
      { src: "/products/colors/watch-s10/natural-studio.jpg", alt: "Apple Watch in Titanium finish", title: "Titanium Studio View" },
    ],
    "space-black": [
      { src: "/products/colors/watch-s10/jet-black-studio.jpg", alt: "Apple Watch in Space Black finish", title: "Space Black Studio View" },
    ],
    blue: [
      { src: "/products/colors/watch-s7/blue-studio.jpg", alt: "Apple Watch in Abyss Blue finish", title: "Blue Studio View" },
    ],
    red: [
      { src: "/products/colors/watch-s7/red-studio.jpg", alt: "Apple Watch in (PRODUCT)RED finish", title: "(PRODUCT)RED Studio View" },
    ],
    "product-red": [
      { src: "/products/colors/watch-s7/red-studio.jpg", alt: "Apple Watch in (PRODUCT)RED finish", title: "(PRODUCT)RED Studio View" },
    ],
  },

  // ===========================================================================
  // AIRPODS MAX (ALL 5 USB-C / GEN 2 FINISHES × 2 GENUINE ANGLES)
  // ===========================================================================
  "airpods-max-usb-c": {
    midnight: [
      { src: "/products/colors/airpods-max/midnight-hero.jpg", alt: "AirPods Max in Midnight front and side ear cup view", title: "Front & Side View" },
      { src: "/products/colors/airpods-max/midnight-studio.png", alt: "AirPods Max in Midnight studio profile", title: "Studio View" },
      { src: "/products/colors/airpods-max-midnight.png", alt: "AirPods Max in Midnight angled view", title: "Angled View" },
    ],
    starlight: [
      { src: "/products/colors/airpods-max/starlight-hero.jpg", alt: "AirPods Max in Starlight front and side ear cup view", title: "Front & Side View" },
      { src: "/products/colors/airpods-max/starlight-studio.png", alt: "AirPods Max in Starlight studio profile", title: "Studio View" },
    ],
    blue: [
      { src: "/products/colors/airpods-max/blue-hero.jpg", alt: "AirPods Max in Blue front and side ear cup view", title: "Front & Side View" },
      { src: "/products/colors/airpods-max/blue-studio.png", alt: "AirPods Max in Blue studio profile", title: "Studio View" },
    ],
    purple: [
      { src: "/products/colors/airpods-max/purple-hero.jpg", alt: "AirPods Max in Purple front and side ear cup view", title: "Front & Side View" },
      { src: "/products/colors/airpods-max/purple-studio.png", alt: "AirPods Max in Purple studio profile", title: "Studio View" },
      { src: "/products/airpods-redesign/hero-airpods-max-2.webp", alt: "AirPods Max in Purple showcase", title: "Showcase View" },
    ],
    orange: [
      { src: "/products/colors/airpods-max/orange-hero.jpg", alt: "AirPods Max in Orange front and side ear cup view", title: "Front & Side View" },
      { src: "/products/colors/airpods-max/orange-studio.png", alt: "AirPods Max in Orange studio profile", title: "Studio View" },
    ],
  },
  "airpods-max-lightning": {
    silver: [
      ...(localCatalogueImageBySlug["airpods-max-lightning"]
        ? [{ src: localCatalogueImageBySlug["airpods-max-lightning"], alt: "AirPods Max (Lightning) in Silver", title: "Studio View" }]
        : []),
    ],
    green: [
      { src: "/products/colors/airpods-max/green-studio.jpg", alt: "AirPods Max (Lightning) in Green", title: "Green Studio View" },
    ],
    "sky-blue": [
      { src: "/products/colors/airpods-max/sky-blue-studio.jpg", alt: "AirPods Max (Lightning) in Sky Blue", title: "Sky Blue Studio View" },
    ],
    "space-gray": [
      { src: "/products/colors/airpods-max/space-gray-studio.jpg", alt: "AirPods Max (Lightning) in Space Gray", title: "Space Gray Studio View" },
    ],
    pink: [
      { src: "/products/colors/airpods-max/pink-studio.jpg", alt: "AirPods Max (Lightning) in Pink", title: "Pink Studio View" },
    ],
  },

  // ===========================================================================
  // IPADS (100% OF ALL MODELS & FINISHES — BRAND NEW & UK USED)
  // ===========================================================================
  "ipad-a16": {
    silver: [
      { src: "/products/colors/ipad-standard/silver-a16.jpg", alt: "iPad (A16) in Silver front and back", title: "Front & Back Studio" },
      { src: "/products/ipad-redesign/lineup-ipad-a16.webp", alt: "iPad (A16) in Silver showcase", title: "Showcase View" },
    ],
    blue: [
      { src: "/products/colors/ipad-standard/blue-a16.jpg", alt: "iPad (A16) in Blue front and back", title: "Front & Back Studio" },
    ],
    pink: [
      { src: "/products/colors/ipad-standard/pink-a16.jpg", alt: "iPad (A16) in Pink front and back", title: "Front & Back Studio" },
      { src: "/products/colors/ipad-standard/pink-side.jpg", alt: "iPad (A16) in Pink rear and side profile", title: "Rear & Side Profile" },
    ],
    yellow: [
      { src: "/products/colors/ipad-standard/yellow-a16.jpg", alt: "iPad (A16) in Yellow front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["ipad-a16"]
        ? [{ src: localCatalogueImageBySlug["ipad-a16"], alt: "iPad (A16) in Yellow showcase", title: "Showcase View" }]
        : []),
    ],
  },
  "ipad-10th-generation": {
    silver: [
      { src: "/products/colors/ipad-standard/silver-10th.jpg", alt: "iPad (10th Generation) in Silver front and back", title: "Front & Back Studio" },
    ],
    blue: [
      { src: "/products/colors/ipad-standard/blue-10th.jpg", alt: "iPad (10th Generation) in Blue front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["ipad-10th-generation"]
        ? [{ src: localCatalogueImageBySlug["ipad-10th-generation"], alt: "iPad (10th Generation) in Blue showcase", title: "Showcase View" }]
        : []),
    ],
    pink: [
      { src: "/products/colors/ipad-standard/pink-10th.jpg", alt: "iPad (10th Generation) in Pink front and back", title: "Front & Back Studio" },
      { src: "/products/colors/ipad-standard/pink-side.jpg", alt: "iPad (10th Generation) in Pink rear and side profile", title: "Rear & Side Profile" },
    ],
    yellow: [
      { src: "/products/colors/ipad-standard/yellow-10th.jpg", alt: "iPad (10th Generation) in Yellow front and back", title: "Front & Back Studio" },
    ],
  },
  "ipad-mini-6": {
    "space-gray": [
      { src: "/products/colors/ipad-mini-6/space-gray-studio.jpg", alt: "iPad mini (6th Gen) in Space Gray front and back", title: "Front & Back Studio" },
    ],
    pink: [
      { src: "/products/colors/ipad-mini-6/pink-studio.jpg", alt: "iPad mini (6th Gen) in Pink front and back", title: "Front & Back Studio" },
    ],
    purple: [
      { src: "/products/colors/ipad-mini-6/purple-studio.jpg", alt: "iPad mini (6th Gen) in Purple front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["ipad-mini-6"]
        ? [{ src: localCatalogueImageBySlug["ipad-mini-6"], alt: "iPad mini (6th Gen) in Purple showcase", title: "Showcase View" }]
        : []),
    ],
    starlight: [
      { src: "/products/colors/ipad-mini-6/starlight-studio.jpg", alt: "iPad mini (6th Gen) in Starlight front and back", title: "Front & Back Studio" },
    ],
  },
  "ipad-mini-a17-pro": {
    blue: [
      { src: "/products/colors/ipad-mini-a17/blue-studio.jpg", alt: "iPad mini (A17 Pro) in Blue front and back", title: "Front & Back Studio" },
      { src: "/products/ipad-redesign/lineup-ipad-mini.webp", alt: "iPad mini (A17 Pro) in Blue angled view", title: "Angled View" },
    ],
    purple: [
      { src: "/products/colors/ipad-mini-a17/purple-studio.jpg", alt: "iPad mini (A17 Pro) in Purple front and back", title: "Front & Back Studio" },
    ],
    starlight: [
      { src: "/products/colors/ipad-mini-a17/starlight-studio.jpg", alt: "iPad mini (A17 Pro) in Starlight front and back", title: "Front & Back Studio" },
      { src: "/products/colors/ipad-mini-a17/starlight-rear.jpg", alt: "iPad mini (A17 Pro) in Starlight rear and side profile", title: "Rear & Side Profile" },
    ],
    "space-gray": [
      { src: "/products/colors/ipad-mini-a17/space-gray-studio.jpg", alt: "iPad mini (A17 Pro) in Space Gray front and back", title: "Front & Back Studio" },
    ],
  },
  "ipad-air-5": {
    "space-gray": [
      { src: "/products/colors/ipad-air-5/space-gray-studio.jpg", alt: "iPad Air (5th Gen) in Space Gray front and back", title: "Front & Back Studio" },
    ],
    starlight: [
      { src: "/products/colors/ipad-air-5/starlight-studio.jpg", alt: "iPad Air (5th Gen) in Starlight front and back", title: "Front & Back Studio" },
    ],
    pink: [
      { src: "/products/colors/ipad-air-5/pink-studio.jpg", alt: "iPad Air (5th Gen) in Pink front and back", title: "Front & Back Studio" },
    ],
    purple: [
      { src: "/products/colors/ipad-air-5/purple-studio.jpg", alt: "iPad Air (5th Gen) in Purple front and back", title: "Front & Back Studio" },
    ],
    blue: [
      { src: "/products/colors/ipad-air-5/blue-studio.jpg", alt: "iPad Air (5th Gen) in Blue front and back", title: "Front & Back Studio" },
    ],
  },
  "ipad-air-11": {
    blue: [
      { src: "/products/campaigns/ipad-air-blue.webp", alt: "iPad Air 11-inch in Blue editorial showcase", title: "Main Finish View" },
      { src: "/products/colors/ipad-air/blue-11-studio.jpg", alt: "iPad Air 11-inch in Blue front and back", title: "Front & Back Studio" },
    ],
    purple: [
      { src: "/products/colors/ipad-air/purple-11-studio.jpg", alt: "iPad Air 11-inch in Purple front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["ipad-air-13-inch-m3"]
        ? [{ src: localCatalogueImageBySlug["ipad-air-13-inch-m3"], alt: "iPad Air in Purple showcase", title: "Showcase View" }]
        : []),
    ],
    starlight: [
      { src: "/products/colors/ipad-air/starlight-11-studio.jpg", alt: "iPad Air 11-inch in Starlight front and back", title: "Front & Back Studio" },
      { src: "/products/campaigns/ipad-air-editorial-pure-white.png", alt: "iPad Air 11-inch in Starlight editorial view", title: "Editorial View" },
    ],
    "space-gray": [
      { src: "/products/campaigns/ipad-air-space-gray.webp", alt: "iPad Air 11-inch in Space Gray showcase", title: "Main Finish View" },
      { src: "/products/colors/ipad-air/space-gray-11-studio.jpg", alt: "iPad Air 11-inch in Space Gray front and back", title: "Front & Back Studio" },
    ],
  },
  "ipad-air-13": {
    blue: [
      { src: "/products/colors/ipad-air/blue-13-studio.jpg", alt: "iPad Air 13-inch in Blue front and back", title: "Front & Back Studio" },
      { src: "/products/campaigns/ipad-air-blue.webp", alt: "iPad Air 13-inch in Blue editorial showcase", title: "Editorial Showcase" },
    ],
    purple: [
      { src: "/products/colors/ipad-air/purple-13-studio.jpg", alt: "iPad Air 13-inch in Purple front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["ipad-air-13-inch-m3"]
        ? [{ src: localCatalogueImageBySlug["ipad-air-13-inch-m3"], alt: "iPad Air 13-inch in Purple showcase", title: "Showcase View" }]
        : []),
    ],
    starlight: [
      { src: "/products/colors/ipad-air/starlight-13-studio.jpg", alt: "iPad Air 13-inch in Starlight front and back", title: "Front & Back Studio" },
      { src: "/products/campaigns/ipad-air-editorial-pure-white.png", alt: "iPad Air 13-inch in Starlight editorial view", title: "Editorial View" },
    ],
    "space-gray": [
      { src: "/products/colors/ipad-air/space-gray-13-studio.jpg", alt: "iPad Air 13-inch in Space Gray front and back", title: "Front & Back Studio" },
      { src: "/products/campaigns/ipad-air-space-gray.webp", alt: "iPad Air 13-inch in Space Gray showcase", title: "Editorial Showcase" },
    ],
  },
  "ipad-pro-11": {
    "space-black": [
      { src: "/products/colors/ipad-pro/space-black-11-m4.jpg", alt: "iPad Pro 11-inch in Space Black front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["ipad-pro-11-inch-m4"]
        ? [{ src: localCatalogueImageBySlug["ipad-pro-11-inch-m4"], alt: "iPad Pro 11-inch in Space Black showcase", title: "Showcase View" }]
        : []),
    ],
    silver: [
      { src: "/products/colors/ipad-pro/silver-11-m4.jpg", alt: "iPad Pro 11-inch in Silver front and back", title: "Front & Back Studio" },
      { src: "/products/colors/ipad-pro/silver-11-m2.jpg", alt: "iPad Pro 11-inch in Silver studio angle", title: "Studio Angle" },
    ],
    "space-gray": [
      { src: "/products/colors/ipad-pro/space-gray-11-m2.jpg", alt: "iPad Pro 11-inch in Space Gray front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["ipad-pro-11-inch-m2"]
        ? [{ src: localCatalogueImageBySlug["ipad-pro-11-inch-m2"], alt: "iPad Pro 11-inch in Space Gray showcase", title: "Showcase View" }]
        : []),
    ],
  },
  "ipad-pro-13": {
    "space-black": [
      { src: "/products/colors/ipad-pro/space-black-13-m5.jpg", alt: "iPad Pro 13-inch in Space Black front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["ipad-pro-13-inch-m5"]
        ? [{ src: localCatalogueImageBySlug["ipad-pro-13-inch-m5"], alt: "iPad Pro 13-inch in Space Black showcase", title: "Showcase View" }]
        : []),
    ],
    silver: [
      { src: "/products/colors/ipad-pro/silver-13-m5.jpg", alt: "iPad Pro 13-inch in Silver front and back", title: "Front & Back Studio" },
      { src: "/products/colors/ipad-pro/silver-129-m2.jpg", alt: "iPad Pro 13-inch in Silver studio angle", title: "Studio Angle" },
    ],
    "space-gray": [
      { src: "/products/colors/ipad-pro/space-gray-129-m2.jpg", alt: "iPad Pro 12.9-inch in Space Gray front and back", title: "Front & Back Studio" },
      ...(localCatalogueImageBySlug["ipad-pro-12-9-inch-m2"]
        ? [{ src: localCatalogueImageBySlug["ipad-pro-12-9-inch-m2"], alt: "iPad Pro 12.9-inch in Space Gray showcase", title: "Showcase View" }]
        : []),
    ],
  },

  // ===========================================================================
  // MACBOOKS — NEO, AIR (13" & 15"), PRO (13", 14", 16") MULTI-ANGLE GALLERIES
  // ===========================================================================
  "macbook-neo": {
    silver: [
      { src: "/products/colors/macbook-neo/silver-open.jpg", alt: "MacBook Neo in Silver open display view", title: "Open Display View" },
      { src: "/products/colors/macbook-neo/silver-keyboard.jpg", alt: "MacBook Neo in Silver keyboard and interior view", title: "Keyboard & Interior" },
      { src: "/products/colors/macbook-neo/silver-studio.jpg", alt: "MacBook Neo in Silver studio view", title: "Studio View" },
    ],
    blush: [
      { src: "/products/colors/macbook-neo/blush-open.webp", alt: "MacBook Neo in Blush open display view", title: "Open Display View" },
      { src: "/products/colors/macbook-neo/blush-keyboard.webp", alt: "MacBook Neo in Blush keyboard and interior view", title: "Keyboard & Interior" },
      { src: "/products/colors/macbook-neo/blush-studio.jpg", alt: "MacBook Neo in Blush studio view", title: "Studio View" },
    ],
    pink: [
      { src: "/products/colors/macbook-neo/blush-open.webp", alt: "MacBook Neo in Pink open display view", title: "Open Display View" },
      { src: "/products/colors/macbook-neo/blush-keyboard.webp", alt: "MacBook Neo in Pink keyboard and interior view", title: "Keyboard & Interior" },
      { src: "/products/colors/macbook-neo/blush-studio.jpg", alt: "MacBook Neo in Pink studio view", title: "Studio View" },
    ],
    citrus: [
      { src: "/products/colors/macbook-neo/citrus-open.webp", alt: "MacBook Neo in Citrus open display view", title: "Open Display View" },
      { src: "/products/colors/macbook-neo/citrus-keyboard.webp", alt: "MacBook Neo in Citrus keyboard and interior view", title: "Keyboard & Interior" },
      { src: "/products/colors/macbook-neo/citrus-studio.jpg", alt: "MacBook Neo in Citrus studio view", title: "Studio View" },
    ],
    lime: [
      { src: "/products/colors/macbook-neo/citrus-open.webp", alt: "MacBook Neo in Lime open display view", title: "Open Display View" },
      { src: "/products/colors/macbook-neo/citrus-keyboard.webp", alt: "MacBook Neo in Lime keyboard and interior view", title: "Keyboard & Interior" },
      { src: "/products/colors/macbook-neo/citrus-studio.jpg", alt: "MacBook Neo in Lime studio view", title: "Studio View" },
    ],
    indigo: [
      { src: "/products/colors/macbook-neo/indigo-open.webp", alt: "MacBook Neo in Indigo open display view", title: "Open Display View" },
      { src: "/products/colors/macbook-neo/indigo-keyboard.webp", alt: "MacBook Neo in Indigo keyboard and interior view", title: "Keyboard & Interior" },
      { src: "/products/colors/macbook-neo/indigo-studio.jpg", alt: "MacBook Neo in Indigo studio view", title: "Studio View" },
    ],
  },
  "macbook-air-13": {
    "sky-blue": [
      { src: "/products/colors/macbook-air/sky-blue-open.webp", alt: "MacBook Air 13-inch in Sky Blue open display view", title: "Open Display View" },
      { src: "/products/colors/macbook-air/sky-blue-lid.webp", alt: "MacBook Air 13-inch in Sky Blue top lid finish", title: "Top Lid Finish" },
      { src: "/products/colors/macbook-air/sky-blue-13-studio.jpg", alt: "MacBook Air 13-inch in Sky Blue studio view", title: "Studio View" },
    ],
    silver: [
      { src: "/products/colors/macbook-air/silver-open.jpg", alt: "MacBook Air 13-inch in Silver open display view", title: "Open Display View" },
      { src: "/products/colors/macbook-air/silver-lid.jpg", alt: "MacBook Air 13-inch in Silver top lid finish", title: "Top Lid Finish" },
      { src: "/products/colors/macbook-air/silver-13-studio.jpg", alt: "MacBook Air 13-inch in Silver studio view", title: "Studio View" },
    ],
    starlight: [
      { src: "/products/colors/macbook-air/starlight-open.webp", alt: "MacBook Air 13-inch in Starlight open display view", title: "Open Display View" },
      { src: "/products/colors/macbook-air/starlight-lid.webp", alt: "MacBook Air 13-inch in Starlight top lid finish", title: "Top Lid Finish" },
      { src: "/products/colors/macbook-air/starlight-13-studio.jpg", alt: "MacBook Air 13-inch in Starlight studio view", title: "Studio View" },
    ],
    midnight: [
      { src: "/products/colors/macbook-air/midnight-open.webp", alt: "MacBook Air 13-inch in Midnight open display view", title: "Open Display View" },
      { src: "/products/colors/macbook-air/midnight-lid.webp", alt: "MacBook Air 13-inch in Midnight top lid finish", title: "Top Lid Finish" },
      { src: "/products/colors/macbook-air/midnight-13-studio.jpg", alt: "MacBook Air 13-inch in Midnight studio view", title: "Studio View" },
    ],
    "space-gray": [
      { src: "/products/colors/macbook-air/space-gray-13-studio.jpg", alt: "MacBook Air 13-inch in Space Gray studio view", title: "Studio View" },
      ...(localCatalogueImageBySlug["macbook-air-13-m3"]
        ? [{ src: localCatalogueImageBySlug["macbook-air-13-m3"], alt: "MacBook Air 13-inch in Space Gray showcase", title: "Showcase View" }]
        : []),
    ],
    gold: [
      { src: "/products/colors/macbook-air/gold-13-studio.jpg", alt: "MacBook Air 13-inch in Gold studio view", title: "Studio View" },
      ...(localCatalogueImageBySlug["macbook-air-13-m1"]
        ? [{ src: localCatalogueImageBySlug["macbook-air-13-m1"], alt: "MacBook Air 13-inch in Gold showcase", title: "Showcase View" }]
        : []),
    ],
  },
  "macbook-air-15": {
    "sky-blue": [
      { src: "/products/colors/macbook-air/sky-blue-open.webp", alt: "MacBook Air 15-inch in Sky Blue open display view", title: "Open Display View" },
      { src: "/products/colors/macbook-air/sky-blue-lid.webp", alt: "MacBook Air 15-inch in Sky Blue top lid finish", title: "Top Lid Finish" },
      { src: "/products/colors/macbook-air/sky-blue-15-studio.jpg", alt: "MacBook Air 15-inch in Sky Blue studio view", title: "Studio View" },
    ],
    silver: [
      { src: "/products/colors/macbook-air/silver-open.jpg", alt: "MacBook Air 15-inch in Silver open display view", title: "Open Display View" },
      { src: "/products/colors/macbook-air/silver-lid.jpg", alt: "MacBook Air 15-inch in Silver top lid finish", title: "Top Lid Finish" },
      { src: "/products/colors/macbook-air/silver-15-studio.jpg", alt: "MacBook Air 15-inch in Silver studio view", title: "Studio View" },
    ],
    starlight: [
      { src: "/products/colors/macbook-air/starlight-open.webp", alt: "MacBook Air 15-inch in Starlight open display view", title: "Open Display View" },
      { src: "/products/colors/macbook-air/starlight-lid.webp", alt: "MacBook Air 15-inch in Starlight top lid finish", title: "Top Lid Finish" },
      { src: "/products/colors/macbook-air/starlight-15-studio.jpg", alt: "MacBook Air 15-inch in Starlight studio view", title: "Studio View" },
    ],
    midnight: [
      { src: "/products/colors/macbook-air/midnight-open.webp", alt: "MacBook Air 15-inch in Midnight open display view", title: "Open Display View" },
      { src: "/products/colors/macbook-air/midnight-lid.webp", alt: "MacBook Air 15-inch in Midnight top lid finish", title: "Top Lid Finish" },
      { src: "/products/colors/macbook-air/midnight-15-studio.jpg", alt: "MacBook Air 15-inch in Midnight studio view", title: "Studio View" },
    ],
    "space-gray": [
      { src: "/products/colors/macbook-air/space-gray-15-studio.jpg", alt: "MacBook Air 15-inch in Space Gray studio view", title: "Studio View" },
      ...(localCatalogueImageBySlug["macbook-air-15-m3"]
        ? [{ src: localCatalogueImageBySlug["macbook-air-15-m3"], alt: "MacBook Air 15-inch in Space Gray showcase", title: "Showcase View" }]
        : []),
    ],
  },
  "macbook-pro-14": {
    "space-black": [
      { src: "/products/colors/macbook-pro/space-black-open.webp", alt: "MacBook Pro 14-inch in Space Black open display view", title: "Open Display View" },
      { src: "/products/colors/macbook-pro/space-black-lid.webp", alt: "MacBook Pro 14-inch in Space Black top lid finish", title: "Top Lid Finish" },
      { src: "/products/colors/macbook-pro/space-black-14-studio.jpg", alt: "MacBook Pro 14-inch in Space Black studio view", title: "Studio View" },
    ],
    silver: [
      { src: "/products/colors/macbook-pro/silver-open.webp", alt: "MacBook Pro 14-inch in Silver open display view", title: "Open Display View" },
      { src: "/products/colors/macbook-pro/silver-lid.webp", alt: "MacBook Pro 14-inch in Silver top lid finish", title: "Top Lid Finish" },
      { src: "/products/colors/macbook-pro/silver-14-studio.jpg", alt: "MacBook Pro 14-inch in Silver studio view", title: "Studio View" },
    ],
    "space-gray": [
      { src: "/products/colors/macbook-pro/space-gray-14-studio.jpg", alt: "MacBook Pro 14-inch in Space Gray studio view", title: "Studio View" },
      ...(localCatalogueImageBySlug["macbook-pro-14-m3"]
        ? [{ src: localCatalogueImageBySlug["macbook-pro-14-m3"], alt: "MacBook Pro 14-inch in Space Gray showcase", title: "Showcase View" }]
        : []),
    ],
  },
  "macbook-pro-16": {
    "space-black": [
      { src: "/products/colors/macbook-pro/space-black-open.webp", alt: "MacBook Pro 16-inch in Space Black open display view", title: "Open Display View" },
      { src: "/products/colors/macbook-pro/space-black-lid.webp", alt: "MacBook Pro 16-inch in Space Black top lid finish", title: "Top Lid Finish" },
      { src: "/products/colors/macbook-pro/space-black-16-studio.jpg", alt: "MacBook Pro 16-inch in Space Black studio view", title: "Studio View" },
    ],
    silver: [
      { src: "/products/colors/macbook-pro/silver-open.webp", alt: "MacBook Pro 16-inch in Silver open display view", title: "Open Display View" },
      { src: "/products/colors/macbook-pro/silver-lid.webp", alt: "MacBook Pro 16-inch in Silver top lid finish", title: "Top Lid Finish" },
      { src: "/products/colors/macbook-pro/silver-16-studio.jpg", alt: "MacBook Pro 16-inch in Silver studio view", title: "Studio View" },
    ],
    "space-gray": [
      { src: "/products/colors/macbook-pro/space-gray-16-studio.jpg", alt: "MacBook Pro 16-inch in Space Gray studio view", title: "Studio View" },
      ...(localCatalogueImageBySlug["macbook-pro-16-m2-pro-max"]
        ? [{ src: localCatalogueImageBySlug["macbook-pro-16-m2-pro-max"], alt: "MacBook Pro 16-inch in Space Gray showcase", title: "Showcase View" }]
        : []),
    ],
  },
  "macbook-pro-13": {
    silver: [
      { src: "/products/colors/macbook-pro/silver-14-studio.jpg", alt: "MacBook Pro 13-inch in Silver studio view", title: "Studio View" },
    ],
    "space-gray": [
      { src: "/products/colors/macbook-pro/space-gray-13-studio.jpg", alt: "MacBook Pro 13-inch in Space Gray studio view", title: "Studio View" },
    ],
  },

  // ===========================================================================
  // ACCESSORIES — ALL 5 MULTI-COLOUR APPLE ACCESSORIES (3–4 ANGLES PER COLOUR!)
  // ===========================================================================
  "apple-usb-c-to-magsafe-3-cable": {
    silver: [
      { src: "/products/colors/accessories/magsafe3-cable-silver-main.jpg", alt: "Apple USB-C to MagSafe 3 Cable in Silver", title: "Main Studio View" },
      { src: "/products/colors/accessories/magsafe3-cable-silver-detail.jpg", alt: "Apple USB-C to MagSafe 3 Cable in Silver connector detail", title: "Connector Detail" },
      { src: "/products/colors/accessories/magsafe3-cable-silver-coiled.jpg", alt: "Apple USB-C to MagSafe 3 Cable in Silver coiled woven view", title: "Woven Cable View" },
    ],
    "space-gray": [
      { src: "/products/colors/accessories/magsafe3-cable-space-gray-main.jpg", alt: "Apple USB-C to MagSafe 3 Cable in Space Gray", title: "Main Studio View" },
      { src: "/products/colors/accessories/magsafe3-cable-space-gray-detail.jpg", alt: "Apple USB-C to MagSafe 3 Cable in Space Gray connector detail", title: "Connector Detail" },
      { src: "/products/colors/accessories/magsafe3-cable-space-gray-coiled.jpg", alt: "Apple USB-C to MagSafe 3 Cable in Space Gray coiled woven view", title: "Woven Cable View" },
    ],
    midnight: [
      { src: "/products/colors/accessories/magsafe3-cable-midnight-main.jpg", alt: "Apple USB-C to MagSafe 3 Cable in Midnight", title: "Main Studio View" },
      { src: "/products/colors/accessories/magsafe3-cable-midnight-detail.jpg", alt: "Apple USB-C to MagSafe 3 Cable in Midnight connector detail", title: "Connector Detail" },
      { src: "/products/colors/accessories/magsafe3-cable-midnight-coiled.jpg", alt: "Apple USB-C to MagSafe 3 Cable in Midnight coiled woven view", title: "Woven Cable View" },
    ],
    starlight: [
      { src: "/products/colors/accessories/magsafe3-cable-starlight-main.jpg", alt: "Apple USB-C to MagSafe 3 Cable in Starlight", title: "Main Studio View" },
      { src: "/products/colors/accessories/magsafe3-cable-starlight-detail.jpg", alt: "Apple USB-C to MagSafe 3 Cable in Starlight connector detail", title: "Connector Detail" },
      { src: "/products/colors/accessories/magsafe3-cable-starlight-coiled.jpg", alt: "Apple USB-C to MagSafe 3 Cable in Starlight coiled woven view", title: "Woven Cable View" },
    ],
    "space-black": [
      { src: "/products/colors/accessories/magsafe3-cable-space-black-main.jpg", alt: "Apple USB-C to MagSafe 3 Cable in Space Black", title: "Main Studio View" },
      { src: "/products/colors/accessories/magsafe3-cable-space-black-detail.jpg", alt: "Apple USB-C to MagSafe 3 Cable in Space Black connector detail", title: "Connector Detail" },
      { src: "/products/colors/accessories/magsafe3-cable-space-black-coiled.jpg", alt: "Apple USB-C to MagSafe 3 Cable in Space Black coiled woven view", title: "Woven Cable View" },
    ],
    "sky-blue": [
      { src: "/products/colors/accessories/magsafe3-cable-sky-blue-main.jpg", alt: "Apple USB-C to MagSafe 3 Cable in Sky Blue", title: "Main Studio View" },
      { src: "/products/colors/accessories/magsafe3-cable-sky-blue-detail.jpg", alt: "Apple USB-C to MagSafe 3 Cable in Sky Blue connector detail", title: "Connector Detail" },
      { src: "/products/colors/accessories/magsafe3-cable-sky-blue-coiled.jpg", alt: "Apple USB-C to MagSafe 3 Cable in Sky Blue coiled woven view", title: "Woven Cable View" },
    ],
  },
  "apple-magic-keyboard-ipad": {
    black: [
      { src: "/products/colors/accessories/magic-keyboard-ipad-black-angled.jpg", alt: "Magic Keyboard for iPad in Black angled view", title: "Angled View" },
      { src: "/products/colors/accessories/magic-keyboard-ipad-black-front.jpg", alt: "Magic Keyboard for iPad in Black front floating view", title: "Front View" },
      { src: "/products/colors/accessories/magic-keyboard-ipad-black-side.jpg", alt: "Magic Keyboard for iPad in Black side cantilever profile", title: "Side Profile" },
      { src: "/products/colors/accessories/magic-keyboard-ipad-black-rear.jpg", alt: "Magic Keyboard for iPad in Black rear shell", title: "Rear Exterior" },
    ],
    white: [
      { src: "/products/colors/accessories/magic-keyboard-ipad-white-angled.webp", alt: "Magic Keyboard for iPad in White angled view", title: "Angled View" },
      { src: "/products/colors/accessories/magic-keyboard-ipad-white-front.jpg", alt: "Magic Keyboard for iPad in White front floating view", title: "Front View" },
      { src: "/products/colors/accessories/magic-keyboard-ipad-white-side.jpg", alt: "Magic Keyboard for iPad in White side cantilever profile", title: "Side Profile" },
      { src: "/products/colors/accessories/magic-keyboard-ipad-white-rear.jpg", alt: "Magic Keyboard for iPad in White rear shell", title: "Rear Exterior" },
    ],
  },
  "apple-magic-mouse": {
    "white-multi-touch-surface": [
      { src: "/products/colors/accessories/magic-mouse-white-angled.jpg", alt: "Magic Mouse with White Multi-Touch Surface angled view", title: "Angled View" },
      { src: "/products/colors/accessories/magic-mouse-white-top.jpg", alt: "Magic Mouse with White Multi-Touch Surface top view", title: "Top Surface" },
      { src: "/products/colors/accessories/magic-mouse-white-side.jpg", alt: "Magic Mouse with White Multi-Touch Surface side profile", title: "Side Profile" },
      { src: "/products/colors/accessories/magic-mouse-white-bottom.jpg", alt: "Magic Mouse with White Multi-Touch Surface bottom view", title: "Underside & USB-C" },
    ],
    white: [
      { src: "/products/colors/accessories/magic-mouse-white-angled.jpg", alt: "Magic Mouse in White angled view", title: "Angled View" },
      { src: "/products/colors/accessories/magic-mouse-white-top.jpg", alt: "Magic Mouse in White top view", title: "Top Surface" },
      { src: "/products/colors/accessories/magic-mouse-white-side.jpg", alt: "Magic Mouse in White side profile", title: "Side Profile" },
      { src: "/products/colors/accessories/magic-mouse-white-bottom.jpg", alt: "Magic Mouse in White bottom view", title: "Underside & USB-C" },
    ],
    "black-multi-touch-surface": [
      { src: "/products/colors/accessories/magic-mouse-black-angled.jpg", alt: "Magic Mouse with Black Multi-Touch Surface angled view", title: "Angled View" },
      { src: "/products/colors/accessories/magic-mouse-black-top.jpg", alt: "Magic Mouse with Black Multi-Touch Surface top view", title: "Top Surface" },
      { src: "/products/colors/accessories/magic-mouse-black-side.jpg", alt: "Magic Mouse with Black Multi-Touch Surface side profile", title: "Side Profile" },
      { src: "/products/colors/accessories/magic-mouse-black-bottom.jpg", alt: "Magic Mouse with Black Multi-Touch Surface bottom view", title: "Underside & USB-C" },
    ],
    black: [
      { src: "/products/colors/accessories/magic-mouse-black-angled.jpg", alt: "Magic Mouse in Black angled view", title: "Angled View" },
      { src: "/products/colors/accessories/magic-mouse-black-top.jpg", alt: "Magic Mouse in Black top view", title: "Top Surface" },
      { src: "/products/colors/accessories/magic-mouse-black-side.jpg", alt: "Magic Mouse in Black side profile", title: "Side Profile" },
      { src: "/products/colors/accessories/magic-mouse-black-bottom.jpg", alt: "Magic Mouse in Black bottom view", title: "Underside & USB-C" },
    ],
  },
  "apple-magic-trackpad": {
    "white-multi-touch-surface": [
      { src: "/products/colors/accessories/magic-trackpad-white-angled.webp", alt: "Magic Trackpad with White Multi-Touch Surface angled view", title: "Angled View" },
      { src: "/products/colors/accessories/magic-trackpad-white-top.jpg", alt: "Magic Trackpad with White Multi-Touch Surface top view", title: "Top Surface" },
      { src: "/products/colors/accessories/magic-trackpad-white-side.jpg", alt: "Magic Trackpad with White Multi-Touch Surface side wedge profile", title: "Side Profile" },
      { src: "/products/colors/accessories/magic-trackpad-white-rear.jpg", alt: "Magic Trackpad with White Multi-Touch Surface rear USB-C view", title: "Rear & USB-C" },
    ],
    white: [
      { src: "/products/colors/accessories/magic-trackpad-white-angled.webp", alt: "Magic Trackpad in White angled view", title: "Angled View" },
      { src: "/products/colors/accessories/magic-trackpad-white-top.jpg", alt: "Magic Trackpad in White top view", title: "Top Surface" },
      { src: "/products/colors/accessories/magic-trackpad-white-side.jpg", alt: "Magic Trackpad in White side wedge profile", title: "Side Profile" },
      { src: "/products/colors/accessories/magic-trackpad-white-rear.jpg", alt: "Magic Trackpad in White rear USB-C view", title: "Rear & USB-C" },
    ],
    "black-multi-touch-surface": [
      { src: "/products/colors/accessories/magic-trackpad-black-angled.webp", alt: "Magic Trackpad with Black Multi-Touch Surface angled view", title: "Angled View" },
      { src: "/products/colors/accessories/magic-trackpad-black-top.jpg", alt: "Magic Trackpad with Black Multi-Touch Surface top view", title: "Top Surface" },
      { src: "/products/colors/accessories/magic-trackpad-black-side.jpg", alt: "Magic Trackpad with Black Multi-Touch Surface side wedge profile", title: "Side Profile" },
      { src: "/products/colors/accessories/magic-trackpad-black-rear.jpg", alt: "Magic Trackpad with Black Multi-Touch Surface rear USB-C view", title: "Rear & USB-C" },
    ],
    black: [
      { src: "/products/colors/accessories/magic-trackpad-black-angled.webp", alt: "Magic Trackpad in Black angled view", title: "Angled View" },
      { src: "/products/colors/accessories/magic-trackpad-black-top.jpg", alt: "Magic Trackpad in Black top view", title: "Top Surface" },
      { src: "/products/colors/accessories/magic-trackpad-black-side.jpg", alt: "Magic Trackpad in Black side wedge profile", title: "Side Profile" },
      { src: "/products/colors/accessories/magic-trackpad-black-rear.jpg", alt: "Magic Trackpad in Black rear USB-C view", title: "Rear & USB-C" },
    ],
  },
  "apple-magic-keyboard-touch-id": {
    "white-keys": [
      { src: "/products/colors/accessories/magic-keyboard-touch-id-white-keys-top.webp", alt: "Magic Keyboard with Touch ID in White Keys top view", title: "Top Layout View" },
      { src: "/products/colors/accessories/magic-keyboard-touch-id-white-keys-front.jpg", alt: "Magic Keyboard with Touch ID in White Keys front edge", title: "Front Profile" },
      { src: "/products/colors/accessories/magic-keyboard-touch-id-white-keys-side.jpg", alt: "Magic Keyboard with Touch ID in White Keys side profile", title: "Side Angle" },
      { src: "/products/colors/accessories/magic-keyboard-touch-id-white-keys-rear.jpg", alt: "Magic Keyboard with Touch ID in White Keys rear USB-C port", title: "Rear & USB-C" },
    ],
    white: [
      { src: "/products/colors/accessories/magic-keyboard-touch-id-white-keys-top.webp", alt: "Magic Keyboard with Touch ID in White Keys top view", title: "Top Layout View" },
      { src: "/products/colors/accessories/magic-keyboard-touch-id-white-keys-front.jpg", alt: "Magic Keyboard with Touch ID in White Keys front edge", title: "Front Profile" },
      { src: "/products/colors/accessories/magic-keyboard-touch-id-white-keys-side.jpg", alt: "Magic Keyboard with Touch ID in White Keys side profile", title: "Side Angle" },
      { src: "/products/colors/accessories/magic-keyboard-touch-id-white-keys-rear.jpg", alt: "Magic Keyboard with Touch ID in White Keys rear USB-C port", title: "Rear & USB-C" },
    ],
    "black-keys": [
      { src: "/products/colors/accessories/magic-keyboard-touch-id-black-keys-top.jpg", alt: "Magic Keyboard with Touch ID in Black Keys top view", title: "Top Layout View" },
      { src: "/products/colors/accessories/magic-keyboard-touch-id-black-keys-front.jpg", alt: "Magic Keyboard with Touch ID in Black Keys front edge", title: "Front Profile" },
      { src: "/products/colors/accessories/magic-keyboard-touch-id-black-keys-side.jpg", alt: "Magic Keyboard with Touch ID in Black Keys side profile", title: "Side Angle" },
      { src: "/products/colors/accessories/magic-keyboard-touch-id-black-keys-rear.jpg", alt: "Magic Keyboard with Touch ID in Black Keys rear USB-C port", title: "Rear & USB-C" },
    ],
    black: [
      { src: "/products/colors/accessories/magic-keyboard-touch-id-black-keys-top.jpg", alt: "Magic Keyboard with Touch ID in Black Keys top view", title: "Top Layout View" },
      { src: "/products/colors/accessories/magic-keyboard-touch-id-black-keys-front.jpg", alt: "Magic Keyboard with Touch ID in Black Keys front edge", title: "Front Profile" },
      { src: "/products/colors/accessories/magic-keyboard-touch-id-black-keys-side.jpg", alt: "Magic Keyboard with Touch ID in Black Keys side profile", title: "Side Angle" },
      { src: "/products/colors/accessories/magic-keyboard-touch-id-black-keys-rear.jpg", alt: "Magic Keyboard with Touch ID in Black Keys rear USB-C port", title: "Rear & USB-C" },
    ],
  },
};

/**
 * Genuine official Apple Watch Band studio photography keyed by band style & band colour.
 * Used strictly as explicitly labeled band-detail previews alongside the selected Watch Case Finish —
 * never replacing or misrepresenting the Watch Case Finish itself.
 */
const WATCH_BAND_GALLERIES: Record<string, Record<string, { src: string; alt: string; exactMatchLabel: string }>> = {
  "sport-band": {
    black: { src: "/products/colors/watch-bands/sport-band-black.jpg", alt: "Apple Watch Sport Band in Black", exactMatchLabel: "Sport Band — Black" },
    midnight: { src: "/products/colors/watch-bands/sport-band-midnight.jpg", alt: "Apple Watch Sport Band in Midnight / After Dark", exactMatchLabel: "Sport Band — Midnight" },
    navy: { src: "/products/colors/watch-bands/sport-band-navy.jpg", alt: "Apple Watch Sport Band in Navy Blue", exactMatchLabel: "Sport Band — Navy" },
    olive: { src: "/products/colors/watch-bands/sport-band-olive.jpg", alt: "Apple Watch Sport Band in Olive", exactMatchLabel: "Sport Band — Olive" },
    starlight: { src: "/products/colors/watch-bands/sport-band-starlight.jpg", alt: "Apple Watch Sport Band in Starlight / Sand", exactMatchLabel: "Sport Band — Starlight" },
    natural: { src: "/products/colors/watch-bands/sport-band-natural.jpg", alt: "Apple Watch Sport Band in Natural / Pavement Grey", exactMatchLabel: "Sport Band — Natural" },
  },
  "sport-loop": {
    black: { src: "/products/colors/watch-bands/sport-loop-black.jpg", alt: "Apple Watch Sport Loop in Black", exactMatchLabel: "Sport Loop — Black" },
    midnight: { src: "/products/colors/watch-bands/sport-loop-midnight.jpg", alt: "Apple Watch Sport Loop in Midnight", exactMatchLabel: "Sport Loop — Midnight" },
    navy: { src: "/products/colors/watch-bands/sport-loop-navy.jpg", alt: "Apple Watch Sport Loop in Navy / Chambray Blue", exactMatchLabel: "Sport Loop — Navy" },
    olive: { src: "/products/colors/watch-bands/sport-loop-olive.jpg", alt: "Apple Watch Sport Loop in Olive", exactMatchLabel: "Sport Loop — Olive" },
    starlight: { src: "/products/colors/watch-bands/sport-loop-starlight.jpg", alt: "Apple Watch Sport Loop in Starlight / Limestone", exactMatchLabel: "Sport Loop — Starlight" },
    natural: { src: "/products/colors/watch-bands/sport-loop-natural.jpg", alt: "Apple Watch Sport Loop in Natural / Light Umber", exactMatchLabel: "Sport Loop — Natural" },
  },
  "solo-loop": {
    black: { src: "/products/colors/watch-bands/solo-loop-black.jpg", alt: "Apple Watch Solo Loop in Black", exactMatchLabel: "Solo Loop — Black" },
    midnight: { src: "/products/colors/watch-bands/solo-loop-midnight.jpg", alt: "Apple Watch Solo Loop in Midnight", exactMatchLabel: "Solo Loop — Midnight" },
    navy: { src: "/products/colors/watch-bands/solo-loop-navy.jpg", alt: "Apple Watch Solo Loop in Navy Blue", exactMatchLabel: "Solo Loop — Navy" },
    olive: { src: "/products/colors/watch-bands/solo-loop-olive.jpg", alt: "Apple Watch Solo Loop in Olive", exactMatchLabel: "Solo Loop — Olive" },
  },
  "milanese-loop": {
    natural: { src: "/products/colors/watch-bands/milanese-loop-natural.jpg", alt: "Apple Watch Milanese Loop in Natural Stainless Steel / Titanium", exactMatchLabel: "Milanese Loop — Natural" },
    black: { src: "/products/colors/watch-bands/milanese-loop-black.jpg", alt: "Apple Watch Milanese Loop in Black Titanium", exactMatchLabel: "Milanese Loop — Black" },
    starlight: { src: "/products/colors/watch-bands/milanese-loop-starlight.jpg", alt: "Apple Watch Milanese Loop in Radiant Gold / Warm Silver", exactMatchLabel: "Milanese Loop — Starlight / Gold" },
    midnight: { src: "/products/colors/watch-bands/milanese-loop-midnight.jpg", alt: "Apple Watch Milanese Loop in Dark Bronze / Slate", exactMatchLabel: "Milanese Loop — Dark Finish" },
  },
  "ocean-band": {
    black: { src: "/products/colors/watch-bands/ocean-band-black.jpg", alt: "Apple Watch Ultra Ocean Band in Black", exactMatchLabel: "Ocean Band — Black" },
    midnight: { src: "/products/colors/watch-bands/ocean-band-midnight.jpg", alt: "Apple Watch Ultra Ocean Band in Dark Midnight", exactMatchLabel: "Ocean Band — Midnight" },
    natural: { src: "/products/colors/watch-bands/ocean-band-natural.jpg", alt: "Apple Watch Ultra Ocean Band in Translucent Gray / Natural", exactMatchLabel: "Ocean Band — Natural" },
    olive: { src: "/products/colors/watch-bands/ocean-band-olive.jpg", alt: "Apple Watch Ultra Ocean Band in Olive / Kelp", exactMatchLabel: "Ocean Band — Olive" },
  },
  "alpine-loop": {
    olive: { src: "/products/colors/watch-bands/alpine-loop-olive.jpg", alt: "Apple Watch Ultra Alpine Loop in Dark Olive", exactMatchLabel: "Alpine Loop — Olive" },
    natural: { src: "/products/colors/watch-bands/alpine-loop-natural.jpg", alt: "Apple Watch Ultra Alpine Loop in Natural / Desert", exactMatchLabel: "Alpine Loop — Natural" },
    starlight: { src: "/products/colors/watch-bands/alpine-loop-starlight.jpg", alt: "Apple Watch Ultra Alpine Loop in Starlight / Desert", exactMatchLabel: "Alpine Loop — Starlight" },
  },
  "trail-loop": {
    black: { src: "/products/colors/watch-bands/trail-loop-black.jpg", alt: "Apple Watch Ultra Trail Loop in Black / Dark Umber", exactMatchLabel: "Trail Loop — Black" },
    midnight: { src: "/products/colors/watch-bands/trail-loop-midnight.jpg", alt: "Apple Watch Ultra Trail Loop in Midnight / Dark Umber", exactMatchLabel: "Trail Loop — Midnight" },
    natural: { src: "/products/colors/watch-bands/trail-loop-natural.jpg", alt: "Apple Watch Ultra Trail Loop in Natural / Sand", exactMatchLabel: "Trail Loop — Natural" },
    starlight: { src: "/products/colors/watch-bands/trail-loop-starlight.jpg", alt: "Apple Watch Ultra Trail Loop in Starlight / Sand", exactMatchLabel: "Trail Loop — Starlight" },
  },
};

/**
 * Resolves a genuine Apple Watch Band studio image for the selected band style & colour.
 * Returns null if no genuine photo exists for that exact style+colour (never fakes a colour match).
 */
export function resolveWatchBandImage(
  bandStyle?: string,
  bandColor?: string
): ColorGalleryImage | null {
  if (!bandStyle || !bandColor) return null;
  const styleKey = normalizeColorKey(bandStyle);
  const colorKey = normalizeColorKey(bandColor);
  const styleMap = WATCH_BAND_GALLERIES[styleKey];
  if (!styleMap) return null;
  const match = styleMap[colorKey];
  if (!match) return null;
  return {
    src: match.src,
    alt: `${match.alt} (Band Detail)`,
    title: `Selected Band: ${match.exactMatchLabel}`,
    isBandView: true,
  };
}

/**
 * Derives authentic Apple Watch case material (Aluminum, Titanium, Stainless Steel, Ceramic)
 * directly from the model and selected case finish.
 */
export function deriveWatchCaseMaterial(
  product?: Pick<Product, "slug" | "name"> | null,
  caseFinish?: string
): string {
  const modelText = `${product?.slug || ""} ${product?.name || ""}`.toLowerCase();
  const finishKey = normalizeColorKey(caseFinish || "");

  if (modelText.includes("ultra")) return "Aerospace-Grade Titanium";
  if (finishKey.includes("ceramic") || finishKey === "pearl-white" || finishKey === "night-blue") {
    return "Polished Ceramic";
  }
  if (
    finishKey.includes("titanium") ||
    finishKey === "natural" ||
    finishKey === "slate" ||
    finishKey === "radiant-gold" ||
    (finishKey === "gold" && /series[\s-]*(10|11|12)/.test(modelText))
  ) {
    return "Polished Titanium";
  }
  if (
    (finishKey === "graphite" || finishKey === "gold") &&
    /series[\s-]*(7|8|9)/.test(modelText)
  ) {
    return "Stainless Steel";
  }
  return "Aluminum";
}

function dedupeImages(images: ColorGalleryImage[]): ColorGalleryImage[] {
  const seen = new Set<string>();
  const out: ColorGalleryImage[] = [];
  for (const img of images) {
    if (!img?.src || seen.has(img.src)) continue;
    seen.add(img.src);
    out.push(img);
  }
  return out;
}

function sortGalleryItems(items: BuyGalleryItem[]): BuyGalleryItem[] {
  return [...items].sort((a, b) => {
    if (a.isMain && !b.isMain) return -1;
    if (!a.isMain && b.isMain) return 1;
    return (a.position ?? 0) - (b.position ?? 0);
  });
}

function itemMatchesColor(
  item: BuyGalleryItem,
  colorVariantId: string,
  colorKey: string
): boolean {
  if (item.colorVariantId) {
    const itemVid = item.colorVariantId.trim().toLowerCase();
    if (itemVid === colorVariantId.toLowerCase()) return true;
    const suffix = itemVid.includes("::") ? itemVid.split("::").pop() : itemVid;
    if (suffix && normalizeColorKey(suffix) === colorKey) return true;
  }
  if (item.colorFinish) {
    return normalizeColorKey(item.colorFinish) === colorKey;
  }
  return false;
}

function itemBelongsToDifferentColor(
  item: BuyGalleryItem,
  colorVariantId: string,
  colorKey: string
): boolean {
  if (!item.colorVariantId && !item.colorFinish) return false;
  return !itemMatchesColor(item, colorVariantId, colorKey);
}

export function resolveVerifiedStaticColorFamily(slug: string, screenSize?: string): string | null {
  const s = slug.toLowerCase();
  if (s.includes("iphone-18-pro")) return "iphone-18-pro";
  if (s === "iphone-duo" || s.includes("iphone-duo")) return "iphone-duo";
  if (s === "iphone-17-pro-max") return "iphone-17-pro-max";
  if (s === "iphone-17-pro") return "iphone-17-pro";
  if (s === "iphone-17") return "iphone-17";
  if (s === "iphone-air") return "iphone-air";
  if (s === "iphone-16-pro" || s === "iphone-16-pro-max") return "iphone-16-pro";
  if (s === "iphone-16" || s === "iphone-16-plus") return "iphone-16";
  if (s === "iphone-16e") return "iphone-16e";
  if (s === "iphone-15-pro" || s === "iphone-15-pro-max") return "iphone-15-pro";
  if (s === "iphone-15" || s === "iphone-15-plus") return "iphone-15";
  if (s === "iphone-14-pro" || s === "iphone-14-pro-max") return "iphone-14-pro";
  if (s === "iphone-14" || s === "iphone-14-plus") return "iphone-14";
  if (s === "iphone-13-pro" || s === "iphone-13-pro-max") return "iphone-13-pro";
  if (s === "iphone-13" || s === "iphone-13-mini") return "iphone-13";
  if (s === "iphone-12-pro" || s === "iphone-12-pro-max") return "iphone-12-pro";
  if (s === "iphone-12" || s === "iphone-12-mini") return "iphone-12";
  if (s === "iphone-11-pro-max") return "iphone-11-pro-max";

  if (s === "apple-watch-ultra-4" || s.includes("ultra-4")) return "apple-watch-ultra-4";
  if (s === "apple-watch-ultra-3" || s.includes("ultra-3")) return "apple-watch-ultra-3";
  if (s === "apple-watch-ultra-2" || s.includes("ultra-2")) return "apple-watch-ultra-2";
  if (s === "apple-watch-series-12" || s.includes("series-12")) return "apple-watch-series-12";
  if (s === "apple-watch-series-11" || s.includes("series-11")) return "apple-watch-series-11";
  if (s === "apple-watch-series-10" || s.includes("series-10")) return "apple-watch-series-10";
  if (s === "apple-watch-se-3" || s.includes("se-3")) return "apple-watch-se-3";
  if (s === "apple-watch-se-2" || s.startsWith("apple-watch-se-2") || s === "apple-watch") return "apple-watch-se-2";
  if (s === "apple-watch-series-7" || s === "apple-watch-series-8" || s === "apple-watch-series-9") {
    return "apple-watch-series-7-8-9";
  }

  if (s === "airpods-max-lightning") return "airpods-max-lightning";
  if (s.includes("airpods-max")) return "airpods-max-usb-c";

  if (s === "ipad-a16") return "ipad-a16";
  if (s === "ipad-10th-generation") return "ipad-10th-generation";
  if (s === "ipad-mini-6" || s === "ipad-mini-6th-generation") return "ipad-mini-6";
  if (s === "ipad-mini-a17-pro" || s === "ipad-mini") return "ipad-mini-a17-pro";
  if (s === "ipad-air-5" || s === "ipad-air-5th-generation") return "ipad-air-5";
  if (s.includes("ipad-air")) {
    const is13 = screenSize === "13-inch" || s.includes("13");
    return is13 ? "ipad-air-13" : "ipad-air-11";
  }
  if (s.includes("ipad-pro")) {
    const is13 = screenSize === "13-inch" || s.includes("13") || s.includes("12-9");
    return is13 ? "ipad-pro-13" : "ipad-pro-11";
  }

  if (s.includes("macbook-neo")) return "macbook-neo";
  if (s.includes("macbook-air")) {
    const is15 = screenSize === "15-inch" || s.includes("15");
    return is15 ? "macbook-air-15" : "macbook-air-13";
  }
  if (s.includes("macbook-pro")) {
    if (s.includes("-13-") || s.endsWith("-13")) return "macbook-pro-13";
    const is16 = screenSize === "16-inch" || s.includes("16");
    return is16 ? "macbook-pro-16" : "macbook-pro-14";
  }

  if (s === "apple-usb-c-to-magsafe-3-cable") return "apple-usb-c-to-magsafe-3-cable";
  if (s === "apple-magic-keyboard-ipad" || s === "magic-keyboard-for-ipad") {
    return "apple-magic-keyboard-ipad";
  }
  if (s === "apple-magic-mouse" || s === "magic-mouse") return "apple-magic-mouse";
  if (s === "apple-magic-trackpad") return "apple-magic-trackpad";
  if (s === "apple-magic-keyboard-touch-id" || s === "magic-keyboard-with-touch-id") {
    return "apple-magic-keyboard-touch-id";
  }
  return null;
}

/**
 * Returns the verified Brand New studio colour keys available for a product slug.
 * Used by purchase-policy checks to detect multi-finish devices without pulling Brand New
 * studio finishes onto UK Used listings.
 */
export function getVerifiedGalleryColorKeys(
  slug?: string | null,
  screenSize?: string | null
): string[] {
  if (!slug) return [];
  const family = resolveVerifiedStaticColorFamily(slug, screenSize || undefined);
  if (!family || !VERIFIED_COLOR_GALLERIES[family]) return [];
  return Object.keys(VERIFIED_COLOR_GALLERIES[family]);
}

/**
 * Returns every verified static studio colour gallery asset and Watch band asset
 * so Admin Media Library can register them and prevent accidental deletion.
 */
export function getAllVerifiedColorGalleryAssets(): VerifiedColorAssetRecord[] {
  const seen = new Set<string>();
  const out: VerifiedColorAssetRecord[] = [];

  for (const [familyKey, colorsMap] of Object.entries(VERIFIED_COLOR_GALLERIES)) {
    for (const [colorKey, list] of Object.entries(colorsMap)) {
      for (let i = 0; i < list.length; i += 1) {
        const img = list[i];
        if (!img?.src || seen.has(img.src)) continue;
        seen.add(img.src);
        out.push({
          src: img.src,
          alt: img.alt,
          title: `${familyKey.replace(/-/g, " ")} — ${colorKey.replace(/-/g, " ")}${img.title ? ` (${img.title})` : ""}`,
          familyKey,
          colorKey,
        });
      }
    }
  }

  for (const [styleKey, bandMap] of Object.entries(WATCH_BAND_GALLERIES)) {
    for (const [colorKey, entry] of Object.entries(bandMap)) {
      if (!entry?.src || seen.has(entry.src)) continue;
      seen.add(entry.src);
      out.push({
        src: entry.src,
        alt: entry.alt,
        title: `Apple Watch Band — ${entry.exactMatchLabel}`,
        familyKey: `watch-band-${styleKey}`,
        colorKey,
      });
    }
  }

  return out;
}

function isPlaceholderColorName(colorName: string): boolean {
  const norm = colorName.trim().toLowerCase();
  return (
    !norm ||
    norm.includes("to confirm") ||
    norm === "tbc" ||
    norm === "tbd" ||
    norm === "assorted" ||
    norm === "various"
  );
}

function textMentionsColor(text: string, colorName: string): boolean {
  const hay = text.toLowerCase().replace(/\bgrey\b/g, "gray");
  const needle = colorName.trim().toLowerCase().replace(/\bgrey\b/g, "gray");
  if (!needle || needle === "standard" || needle === "default") return false;
  return hay.includes(needle);
}

function normalizeGalleryModelText(value: string): string {
  return value
    .toLowerCase()
    .replace(/iphone(?=\d)/g, "iphone ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isVerifiedBrandNewStaticImageForSelection(
  image: ColorGalleryImage,
  slug: string,
  selectedColor: string,
  screenSize?: string,
  productColors: string[] = []
): boolean {
  const normalizedSlug = slug.toLowerCase().replace(/-inch-/g, "-");
  const normalizedAlt = normalizeGalleryModelText(image.alt);

  // Several older iPhone maps intentionally share a family key. Only expose one of
  // those static frames in the Brand New catalogue when its alt and asset identify
  // the exact model currently selected (for example, Pro vs Pro Max).
  if (normalizedSlug.startsWith("iphone-")) {
    const expectedModel = normalizedSlug.replace(/-/g, " ");
    const modelIndex = normalizedAlt.indexOf(expectedModel);
    if (modelIndex < 0) return false;

    const afterModel = normalizedAlt.slice(modelIndex + expectedModel.length).trim();
    const nextWord = afterModel.split(" ")[0];
    const modelQualifiers = new Set(["pro", "max", "plus", "mini", "e"]);
    const expectedHasQualifier = /(?:^| )(?:pro|max|plus|mini|e)$/.test(expectedModel);
    if (!expectedHasQualifier && modelQualifiers.has(nextWord)) return false;

    const sourceHasMax = /(?:^|[^a-z])max(?:[^a-z]|$)/i.test(image.src);
    const expectedHasMax = /(?:^| )max$/.test(expectedModel);
    if (sourceHasMax !== expectedHasMax) return false;
  }

  // MacBook Air's static assets are separated by chassis size. Also reject any
  // imported generation-specific showcase that does not match the selected model.
  if (normalizedSlug.includes("macbook-air")) {
    const size = screenSize?.match(/\b(13|15)-inch\b/i)?.[1];
    if (size && !normalizedAlt.includes(`macbook air ${size} inch`)) return false;

    const selectedGeneration = normalizedSlug.match(/(?:^|-)m(\d+)(?:-|$)/)?.[1];
    const imageGeneration = image.src.match(/macbook-air[^/]*?-m(\d+)(?:[-./]|$)/i)?.[1];
    if (imageGeneration && selectedGeneration && imageGeneration !== selectedGeneration) return false;
  }

  // MacBook Pro's static galleries are chassis-size specific even when the
  // physical finish assets are shared across chip generations.
  if (normalizedSlug.includes("macbook-pro")) {
    const size =
      screenSize?.match(/\b(13|14|16)-inch\b/i)?.[1] ??
      normalizedSlug.match(/macbook-pro-(13|14|16)(?:-inch|-|$)/)?.[1];
    if (size && !normalizedAlt.includes(`macbook pro ${size} inch`)) return false;
  }

  const selectedColorKey = normalizeColorKey(selectedColor);
  const siblingColors = productColors.filter(
    (color) => normalizeColorKey(extractPrimaryColorLabel(color)) !== selectedColorKey
  );
  if (siblingColors.some((color) => textMentionsColor(image.alt, color))) return false;

  return true;
}

export interface ResolveColorGalleryOptions {
  product?: Product | null;
  slug?: string;
  selectedColor?: string;
  screenSize?: string;
  publishedGallery?: ProductBuyGallery | null;
  fallbackImages?: ColorGalleryImage[];
  watchBandStyle?: string;
  watchBandColor?: string;
  /** Suppress ambiguous generic fallbacks while allowing exact managed or verified model/finish images. */
  requireManagedImages?: boolean;
  /**
   * When true and the product has multiple colour options, never silently display a different colour's
   * image or unassigned generic fallback when the selected colour has no dedicated photo.
   */
  strictColorIsolation?: boolean;
}

/** Exact verified finish synonym pairs for models that use alternate naming across CMS/Admin. */
const FAMILY_COLOR_SYNONYMS: Record<string, Record<string, string[]>> = {
  "macbook-neo": {
    pink: ["blush"],
    blush: ["pink"],
    lime: ["citrus"],
    citrus: ["lime"],
  },
};

function getEquivalentColorKeys(slug: string, colorKey: string, screenSize?: string): string[] {
  const familyKey = resolveVerifiedStaticColorFamily(slug, screenSize);
  const aliases = familyKey ? FAMILY_COLOR_SYNONYMS[familyKey]?.[colorKey] ?? [] : [];
  return [colorKey, ...aliases];
}

/**
 * Shared Apple-style Colour-to-Gallery Resolver.
 * Guarantees:
 * 1. Dedicated colour-variant photos (keyed by stable colorVariantId or finishItems or tagged items)
 *    always take top priority and display ONLY images belonging to the selected colour.
 * 2. Verified single-colour studio photos switch both main image and thumbnails cleanly without
 *    ever polluting the gallery with sibling colours.
 * 3. For Apple Watch, appends the explicitly labeled genuine Band Detail studio view for the
 *    selected band style & band colour without altering or mislabeling the selected Case Finish.
 * 4. Missing colour-specific assets normally fall back to unassigned neutral product images,
 *    excluding images tagged for other colours. Brand New callers can suppress ambiguous generic
 *    fallbacks while retaining verified static assets that identify the exact model and finish.
 */
export function resolveColorGallery({
  product,
  slug: explicitSlug,
  selectedColor,
  screenSize,
  publishedGallery,
  fallbackImages = [],
  watchBandStyle,
  watchBandColor,
  requireManagedImages = false,
  strictColorIsolation = false,
}: ResolveColorGalleryOptions): ResolvedColorGallery {
  const slug = product?.slug || explicitSlug || "";
  const primaryColor = extractPrimaryColorLabel(
    selectedColor || product?.defaultColor || product?.colors?.[0] || ""
  );
  const colorKey = normalizeColorKey(primaryColor);
  const equivalentColorKeys = getEquivalentColorKeys(slug, colorKey, screenSize);
  const matchesTargetColorKey = (candidate?: string | null): boolean => {
    if (!candidate) return false;
    return equivalentColorKeys.includes(normalizeColorKey(candidate));
  };
  const colorVariantId = buildColorVariantId(slug || product?.id, primaryColor);
  const productName = product?.name || "Product";
  const hasAmbiguousLane = hasMixedProductVariantConditionLanes(product) && !product?.conditionLane;
  const conditionLane = getUnambiguousProductConditionLane(product);
  const laneProductImages = product && conditionLane
    ? getProductImagesForConditionLane(product, conditionLane)
    : hasAmbiguousLane ? [] : product?.images ?? [];
  const filterAssignedItems = (items: BuyGalleryItem[]) => items.filter((item) => {
    if (hasAmbiguousLane) return false;
    if (!conditionLane) return true;
    if (conditionLane === "uk-used" && item.conditionLane !== "uk-used") return false;
    if (conditionLane === "brand-new" && item.conditionLane === "uk-used") return false;
    if (item.variantIds?.length) {
      return Boolean(item.variantIds.every((id) =>
        product?.variants?.some((variant) => variant.id === id && getVariantConditionLane(variant.condition) === conditionLane)));
    }
    return conditionLane === "brand-new";
  });
  const galleryForLane = hasAmbiguousLane
    ? null
    : !conditionLane
    ? publishedGallery
    : publishedGallery && (
        publishedGallery.conditionLane === conditionLane ||
        (conditionLane === "brand-new" && !publishedGallery.conditionLane)
      )
      ? {
          ...publishedGallery,
          items: filterAssignedItems(publishedGallery.items || []),
          finishItems: publishedGallery.finishItems
            ? Object.fromEntries(Object.entries(publishedGallery.finishItems).map(([key, items]) => [key, filterAssignedItems(items)]))
            : undefined,
          colorVariantGalleries: publishedGallery.colorVariantGalleries
            ? Object.fromEntries(Object.entries(publishedGallery.colorVariantGalleries).map(([key, items]) => [key, filterAssignedItems(items)]))
            : undefined,
        }
      : null;

  const bandImage =
    !hasAmbiguousLane && conditionLane !== "uk-used" && watchBandStyle && watchBandColor
      ? resolveWatchBandImage(watchBandStyle, watchBandColor) || undefined
      : undefined;

  const finalize = (base: Omit<ResolvedColorGallery, "bandImage">): ResolvedColorGallery => {
    const withBand = bandImage ? dedupeImages([...base.images, bandImage]) : base.images;
    return {
      ...base,
      images: withBand,
      mainImage: withBand[0],
      bandImage,
    };
  };

  // -------------------------------------------------------------------------
  // TIER 1: Admin-published / draft per-colour-variant gallery (highest authority)
  // -------------------------------------------------------------------------
  if (galleryForLane && primaryColor) {
    // 1a. Stable colorVariantGalleries map ("<slug>::<colorKey>")
    const cvMap = galleryForLane.colorVariantGalleries;
    if (cvMap) {
      let matched = cvMap[colorVariantId];
      if (!matched) {
        for (const [k, list] of Object.entries(cvMap)) {
          const suffix = k.includes("::") ? k.split("::").pop() : k;
          if (suffix && matchesTargetColorKey(suffix) && list?.length) {
            matched = list;
            break;
          }
        }
      }
      if (matched && matched.length > 0) {
        const sorted = sortGalleryItems(matched).map((it) => ({
          src: it.src,
          alt: it.alt || `${productName} in ${primaryColor}`,
          title: it.title,
          colorVariantId,
          colorFinish: primaryColor,
          imagePresentation: it.imagePresentation,
        }));
        const images = dedupeImages(sorted);
        return finalize({
          images,
          mainImage: images[0],
          colorVariantId,
          colorKey,
          colorName: primaryColor,
          source: "published_color_variant",
          hasDedicatedColorImages: true,
        });
      }
    }

    // 1b. Legacy finishItems map matched via canonical normalized colorKey
    if (galleryForLane.finishItems) {
      for (const [fKey, list] of Object.entries(galleryForLane.finishItems)) {
        if (matchesTargetColorKey(fKey) && list && list.length > 0) {
          const sorted = sortGalleryItems(list)
            .filter((it) => !itemBelongsToDifferentColor(it, colorVariantId, colorKey) || matchesTargetColorKey(it.colorFinish))
            .map((it) => ({
              src: it.src,
              alt: it.alt || `${productName} in ${primaryColor}`,
              title: it.title,
              colorVariantId,
              colorFinish: primaryColor,
              imagePresentation: it.imagePresentation,
            }));
          const images = dedupeImages(sorted);
          if (images.length > 0) {
            return finalize({
              images,
              mainImage: images[0],
              colorVariantId,
              colorKey,
              colorName: primaryColor,
              source: "published_color_variant",
              hasDedicatedColorImages: true,
            });
          }
        }
      }
    }

    // 1c. Explicitly colour-tagged items inside galleryForLane.items
    const taggedMatches = sortGalleryItems(
      (galleryForLane.items || []).filter(
        (it) => itemMatchesColor(it, colorVariantId, colorKey) || matchesTargetColorKey(it.colorFinish)
      )
    );
    if (taggedMatches.length > 0) {
      const images = dedupeImages(
        taggedMatches.map((it) => ({
          src: it.src,
          alt: it.alt || `${productName} in ${primaryColor}`,
          title: it.title,
          colorVariantId,
          colorFinish: primaryColor,
          imagePresentation: it.imagePresentation,
        }))
      );
      return finalize({
        images,
        mainImage: images[0],
        colorVariantId,
        colorKey,
        colorName: primaryColor,
        source: "published_color_variant",
        hasDedicatedColorImages: true,
      });
    }
  }

  // -------------------------------------------------------------------------
  // TIER 2: Admin product.colorImages ("finish-img:" tags) or explicitly colour-named product.images
  // -------------------------------------------------------------------------
  if (product && primaryColor) {
    const colorMatched: ColorGalleryImage[] = [];

    if (!hasAmbiguousLane && conditionLane !== "uk-used" && product.colorImages) {
      for (const [k, url] of Object.entries(product.colorImages)) {
        if (url && matchesTargetColorKey(k)) {
          colorMatched.push({
            src: url,
            alt: `${productName} in ${primaryColor}`,
            colorVariantId,
            colorFinish: primaryColor,
          });
        }
      }
    }

    const siblingColors = (product.colors || []).filter(
      (c) => !matchesTargetColorKey(c)
    );
    // 2a. Explicitly colorFinish-tagged ProductImage entries (highest priority for Admin per-colour uploads in both Brand New & UK Used)
    const explicitFinishTaggedImages = laneProductImages.filter(
      (img) => Boolean(img.colorFinish?.trim()) && matchesTargetColorKey(img.colorFinish)
    );
    for (const img of explicitFinishTaggedImages) {
      colorMatched.push({
        src: img.src,
        alt: img.alt || `${productName} in ${primaryColor}`,
        colorVariantId,
        colorFinish: primaryColor,
        imagePresentation: img.imagePresentation,
      });
    }

    // 2b. Alt-text matched ProductImage entries (strictly skipping images tagged for another finish!)
    for (const img of laneProductImages) {
      if (img.colorFinish?.trim() && !matchesTargetColorKey(img.colorFinish)) continue;
      if (img.colorFinish?.trim() && matchesTargetColorKey(img.colorFinish)) continue;
      const alt = img.alt || "";
      if (
        textMentionsColor(alt, primaryColor) &&
        !siblingColors.some((sib) => textMentionsColor(alt, sib))
      ) {
        colorMatched.push({
          src: img.src,
          alt: alt || `${productName} in ${primaryColor}`,
          colorVariantId,
          colorFinish: primaryColor,
          imagePresentation: img.imagePresentation,
        });
      }
    }

    const safeColorMatched = requireManagedImages
      ? colorMatched.filter((image) =>
          Boolean(image.colorFinish) &&
          (explicitFinishTaggedImages.some((tagged) => tagged.src === image.src) ||
            (product.colorImages && Object.values(product.colorImages).includes(image.src)) ||
            isVerifiedBrandNewStaticImageForSelection(
              image,
              slug,
              primaryColor,
              screenSize,
              product.colors || []
            ))
        )
      : colorMatched;
    const deduped = dedupeImages(safeColorMatched);
    if (deduped.length > 0) {
      // If Tier 2 only matched legacy alt-text images (not explicit Admin finish-img overrides)
      // and verified multi-angle studio photos exist for this exact colour, combine them cleanly
      // so customers get the full multi-angle gallery while preserving any custom uploaded hero!
      const hasExplicitColorMap = Boolean(
        product.colorImages &&
          Object.entries(product.colorImages).some(([k, url]) => Boolean(url && normalizeColorKey(k) === colorKey))
      );
      let combined = deduped;
      if (!hasExplicitColorMap && slug) {
        const familyKey = resolveVerifiedStaticColorFamily(slug, screenSize);
        const staticMatches = familyKey ? VERIFIED_COLOR_GALLERIES[familyKey]?.[colorKey] : undefined;
        const safeStaticMatches = hasAmbiguousLane || conditionLane === "uk-used"
          ? []
          : requireManagedImages
          ? (staticMatches || []).filter((image) =>
              isVerifiedBrandNewStaticImageForSelection(
                image,
                slug,
                primaryColor,
                screenSize,
                product.colors || []
              )
            )
          : staticMatches;
        if (safeStaticMatches && safeStaticMatches.length > 0) {
          const isRemoteCustom = (u: string) => /^https?:\/\//i.test(u);
          const customRemote = deduped.filter((img) => isRemoteCustom(img.src));
          const taggedStatic = safeStaticMatches.map((img) => ({
            ...img,
            colorVariantId,
            colorFinish: primaryColor,
          }));
          combined = dedupeImages(
            customRemote.length > 0
              ? [...customRemote, ...taggedStatic]
              : [...taggedStatic, ...deduped]
          );
        }
      }
      return finalize({
        images: combined,
        mainImage: combined[0],
        colorVariantId,
        colorKey,
        colorName: primaryColor,
        source: "product_color_map",
        hasDedicatedColorImages: true,
      });
    }
  }

  // -------------------------------------------------------------------------
  // TIER 3: Verified authentic single-colour studio imagery (strictly THIS colour only!)
  // -------------------------------------------------------------------------
  if (!hasAmbiguousLane && conditionLane !== "uk-used" && slug && primaryColor) {
    const normalizedSlug = slug.toLowerCase().replace(/-inch-/g, "-");
    const familyKey = requireManagedImages
      ? normalizedSlug === "iphone-16-pro-max"
        ? "iphone-16-pro-max"
        : normalizedSlug === "iphone-18-pro-max"
          ? null
          : resolveVerifiedStaticColorFamily(slug, screenSize)
      : resolveVerifiedStaticColorFamily(slug, screenSize);
    if (familyKey && VERIFIED_COLOR_GALLERIES[familyKey]) {
      const familyMap = VERIFIED_COLOR_GALLERIES[familyKey];
      const staticCandidates =
        equivalentColorKeys
          .map((candidateKey) => familyMap[candidateKey])
          .find((list) => Array.isArray(list) && list.length > 0) || [];
      const matchedStatic = requireManagedImages
        ? staticCandidates.filter((image) =>
            isVerifiedBrandNewStaticImageForSelection(
              image,
              normalizedSlug,
              primaryColor,
              screenSize,
              product?.colors || []
            )
          )
        : staticCandidates;
      if (matchedStatic && matchedStatic.length > 0) {
        const images = dedupeImages(
          matchedStatic.map((img) => ({
            ...img,
            colorVariantId,
            colorFinish: primaryColor,
          }))
        );
        return finalize({
          images,
          mainImage: images[0],
          colorVariantId,
          colorKey,
          colorName: primaryColor,
          source: "verified_static_color",
          hasDedicatedColorImages: true,
        });
      }
    }
  }

  // -------------------------------------------------------------------------
  // TIER 3b: Single-finish products (e.g. White AirPods, Silver Mac mini, Clear Case)
  // -------------------------------------------------------------------------
  const productColors = (product?.colors || []).map((c) => c.trim()).filter(Boolean);
  const hasAnyExplicitColorTaggedImage =
    laneProductImages.some((img) => Boolean(img.colorFinish?.trim())) ||
    Boolean(galleryForLane?.colorVariantGalleries && Object.keys(galleryForLane.colorVariantGalleries).length > 0) ||
    Boolean(galleryForLane?.finishItems && Object.keys(galleryForLane.finishItems).length > 0) ||
    Boolean(galleryForLane?.items?.some((it) => Boolean(it.colorFinish?.trim() || it.colorVariantId?.trim())));
  const hasUnassignedUkUsedUnitPhotos =
    conditionLane === "uk-used" &&
    !hasAnyExplicitColorTaggedImage &&
    (laneProductImages.length > 0 || Boolean(galleryForLane?.items?.length));

  if ((requireManagedImages || strictColorIsolation) && productColors.length > 1 && !hasUnassignedUkUsedUnitPhotos) {
    return finalize({
      images: [],
      mainImage: undefined,
      colorVariantId,
      colorKey,
      colorName: primaryColor,
      source: "empty",
      hasDedicatedColorImages: false,
    });
  }
  if (
    product &&
    productColors.length === 1 &&
    primaryColor &&
    !isPlaceholderColorName(primaryColor) &&
    normalizeColorKey(extractPrimaryColorLabel(productColors[0])) === colorKey
  ) {
    const singleFinishCandidates: ColorGalleryImage[] = [];
    if (galleryForLane?.items?.length) {
      for (const it of sortGalleryItems(galleryForLane.items)) {
        singleFinishCandidates.push({
          src: it.src,
          alt: it.alt || `${productName} in ${primaryColor}`,
          title: it.title,
          colorVariantId,
          colorFinish: primaryColor,
          imagePresentation: it.imagePresentation,
        });
      }
    }
    if (singleFinishCandidates.length === 0 && laneProductImages.length) {
      const mainIdx = Math.max(0, Math.min(product.primaryImageIndex ?? 0, laneProductImages.length - 1));
      const ordered = [
        laneProductImages[mainIdx],
        ...laneProductImages.filter((_, idx) => idx !== mainIdx),
      ].filter(Boolean);
      for (const img of ordered) {
        singleFinishCandidates.push({
          src: img.src,
          alt: img.alt || `${productName} in ${primaryColor}`,
          colorVariantId,
          colorFinish: primaryColor,
          imagePresentation: img.imagePresentation,
        });
      }
    }
    if (!hasAmbiguousLane && conditionLane !== "uk-used" && !requireManagedImages && singleFinishCandidates.length === 0 && slug && localCatalogueImageBySlug[slug]) {
      singleFinishCandidates.push({
        src: localCatalogueImageBySlug[slug],
        alt: `${productName} in ${primaryColor}`,
        colorVariantId,
        colorFinish: primaryColor,
      });
    }
    const dedupedSingle = dedupeImages(singleFinishCandidates);
    if (dedupedSingle.length > 0) {
      return finalize({
        images: dedupedSingle,
        mainImage: dedupedSingle[0],
        colorVariantId,
        colorKey,
        colorName: primaryColor,
        source: "product_color_map",
        hasDedicatedColorImages: true,
      });
    }
  }

  // -------------------------------------------------------------------------
  // TIER 4: Graceful neutral fallback — strictly EXCLUDES any image tagged for a DIFFERENT colour!
  // -------------------------------------------------------------------------
  const siblingColors = (product?.colors || []).filter(
    (c) => normalizeColorKey(c) !== colorKey
  );
  const neutralCandidates: ColorGalleryImage[] = [];

  if (galleryForLane?.items?.length) {
    for (const it of sortGalleryItems(galleryForLane.items)) {
      if (itemBelongsToDifferentColor(it, colorVariantId, colorKey)) continue;
      if (siblingColors.some((sib) => textMentionsColor(it.alt || "", sib))) continue;
      neutralCandidates.push({
        src: it.src,
        alt: it.alt || `${productName}${primaryColor ? ` — ${primaryColor}` : ""}`,
        title: it.title,
        imagePresentation: it.imagePresentation,
      });
    }
  }

  if (neutralCandidates.length === 0 && laneProductImages.length) {
    const mainIdx = Math.max(0, Math.min(product?.primaryImageIndex ?? 0, laneProductImages.length - 1));
    const ordered = [
      laneProductImages[mainIdx],
      ...laneProductImages.filter((_, idx) => idx !== mainIdx),
    ].filter(Boolean);

    for (const img of ordered) {
      if (img.colorFinish?.trim() && !matchesTargetColorKey(img.colorFinish)) continue;
      if (!hasUnassignedUkUsedUnitPhotos && siblingColors.some((sib) => textMentionsColor(img.alt || "", sib))) continue;
      neutralCandidates.push({
        src: img.src,
        alt: img.alt || `${productName}${primaryColor ? ` — ${primaryColor}` : ""}`,
        imagePresentation: img.imagePresentation,
      });
    }
  }

  if (!hasAmbiguousLane && conditionLane !== "uk-used" && !requireManagedImages && neutralCandidates.length === 0 && fallbackImages.length > 0) {
    for (const img of fallbackImages) {
      if (siblingColors.some((sib) => textMentionsColor(img.alt || "", sib))) continue;
      neutralCandidates.push(img);
    }
  }

  if (!hasAmbiguousLane && conditionLane !== "uk-used" && !requireManagedImages && neutralCandidates.length === 0 && slug && localCatalogueImageBySlug[slug]) {
    neutralCandidates.push({
      src: localCatalogueImageBySlug[slug],
      alt: `${productName}${primaryColor ? ` — ${primaryColor}` : ""}`,
    });
  }

  const finalNeutral = dedupeImages(neutralCandidates);
  return finalize({
    images: finalNeutral,
    mainImage: finalNeutral[0],
    colorVariantId,
    colorKey,
    colorName: primaryColor,
    source: finalNeutral.length > 0 ? "neutral_fallback" : "empty",
    hasDedicatedColorImages: false,
  });
}

export interface ProductColorCoverageSummary {
  totalColors: number;
  coveredColors: string[];
  missingColors: string[];
  hasAllDedicatedPhotos: boolean;
}

/**
 * Audits which colours of a product have real dedicated colour-specific photos
 * versus which colours still need colour photography uploaded in Admin.
 */
export function auditProductColorCoverage(
  product: Product,
  publishedGallery?: ProductBuyGallery | null
): ProductColorCoverageSummary {
  const colors = (product.colors || []).map((c) => c.trim()).filter(Boolean);
  const coveredColors: string[] = [];
  const missingColors: string[] = [];

  for (const color of colors) {
    const resolved = resolveColorGallery({
      product,
      slug: product.slug,
      selectedColor: color,
      publishedGallery,
    });
    if (resolved.hasDedicatedColorImages && resolved.images.length > 0) {
      coveredColors.push(color);
    } else {
      missingColors.push(color);
    }
  }

  return {
    totalColors: colors.length,
    coveredColors,
    missingColors,
    hasAllDedicatedPhotos: colors.length > 0 && missingColors.length === 0,
  };
}
