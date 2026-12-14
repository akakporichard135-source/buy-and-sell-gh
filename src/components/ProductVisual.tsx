import { Headphones, Laptop, Smartphone, Sparkles, Tablet, Watch } from "lucide-react";
import type { Product } from "../types/product";
import { requiresRealProductPhotos, resolveCatalogueProductImage, resolveProductImage } from "../utils/productImages";
import {
  resolveImageFrameStyle,
  resolveImagePresentationStyle,
  useIsMobileViewport,
} from "../cms/imagePresentation";
import { sanitizeProductAltText } from "../cms/mediaHygiene";
import { useUnifiedStudioImageUrl } from "../cms/unifiedProductCutout";
import {
  applyProductProportionStyle,
  getProductImageProportionProfile,
} from "../utils/productImageProportions";

function DeviceSilhouetteIcon({ category }: { category: string }) {
  if (category === "iPhones" || category === "Phones & Tablets") {
    return <Smartphone size={30} className="text-black/35 stroke-[1.25]" />;
  }
  if (category === "MacBooks" || category === "Laptops & Computers") {
    return <Laptop size={30} className="text-black/35 stroke-[1.25]" />;
  }
  if (category === "iPads" || category === "Tablets") {
    return <Tablet size={30} className="text-black/35 stroke-[1.25]" />;
  }
  if (category === "Apple Watches" || category === "Smart Watches") {
    return <Watch size={30} className="text-black/35 stroke-[1.25]" />;
  }
  if (category === "AirPods" || category.includes("Audio")) {
    return <Headphones size={30} className="text-black/35 stroke-[1.25]" />;
  }
  return <Sparkles size={28} className="text-black/35 stroke-[1.25]" />;
}

export function ProductVisual({
  product,
  size = "card",
  priority = false,
  imageVariant = "default",
  overrideImageSrc,
}: {
  product: Product;
  size?: "card" | "large";
  priority?: boolean;
  imageVariant?: "default" | "catalogue";
  overrideImageSrc?: string;
}) {
  const isMobile = useIsMobileViewport();
  const resolved = imageVariant === "catalogue" ? resolveCatalogueProductImage(product) : resolveProductImage(product);
  const matchingCatalogImage = overrideImageSrc
    ? product.images?.find((item) => item.src === overrideImageSrc)
    : resolved;
  const imagePresentation = matchingCatalogImage?.imagePresentation;
  const image = overrideImageSrc
    ? { src: overrideImageSrc, alt: product.name, imagePresentation }
    : resolved;
  const cleanProductStage = product.category === "Accessories" || product.category === "AirPods";
  const { src: unifiedProductSrc, isUnifiedCutout } = useUnifiedStudioImageUrl(
    image?.src,
    imagePresentation,
    {
      sectionBackground: "#ffffff",
      fit: "contain",
      isMobile,
      enabled: Boolean(image?.src),
    }
  );
  if (image) {
    const frameStyle = resolveImageFrameStyle(imagePresentation, {
      isMobile,
      clearContainerTintOnInherit: true,
    });
    const resolvedSrc = unifiedProductSrc || image.src;
    const proportionProfile = getProductImageProportionProfile({
      slug: product.slug,
      name: product.name,
      category: product.category,
      alt: image.alt,
    });
    const baseImgStyle = resolveImagePresentationStyle(imagePresentation, {
      isMobile,
      defaultFit: "contain",
      sectionBackground: "#ffffff",
    });
    const imgStyle =
      size === "card"
        ? applyProductProportionStyle(
            baseImgStyle,
            proportionProfile,
            "card",
            imagePresentation,
            isMobile
          )
        : baseImgStyle;
    return (
      <div
        className={`product-visual product-image-frame ${cleanProductStage ? "product-visual-clean" : ""} relative grid min-w-0 overflow-hidden rounded-2xl ${
          size === "large" ? "min-h-[360px]" : "min-h-[230px]"
        } place-items-center`}
        data-proportion={proportionProfile.archetype}
        style={frameStyle}
      >
        <img
          key={resolvedSrc}
          src={resolvedSrc}
          alt={sanitizeProductAltText(image.alt, product.name)}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          className="product-render-image"
          data-unified-cutout={isUnifiedCutout ? "true" : undefined}
          style={imgStyle}
        />
      </div>
    );
  }

  const supportsDeviceIllustration = ["iPhones", "iPads", "MacBooks", "Apple Watches", "AirPods"].includes(product.category);

  if (requiresRealProductPhotos(product) || !supportsDeviceIllustration) {
    return (
      <div
        className={`product-visual product-photo-placeholder ${cleanProductStage ? "product-visual-clean" : ""} relative flex flex-col items-center justify-center gap-2.5 min-w-0 overflow-hidden rounded-2xl bg-[#f5f5f7] ${
          size === "large" ? "min-h-[360px]" : "min-h-[230px]"
        } p-6 text-center`}
        role="img"
        aria-label={`${product.name} photos are coming soon`}
      >
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-xs">
          <DeviceSilhouetteIcon category={product.category} />
        </div>
        <span className="text-xs font-medium text-[#86868b] tracking-tight">
          {requiresRealProductPhotos(product) ? "Photos coming soon" : "Image coming soon"}
        </span>
      </div>
    );
  }

  const isAirPods = product.category === "AirPods";
  const isWatch = product.category === "Apple Watches";
  const isTablet = product.category === "iPads" || product.category === "MacBooks";
  const modelClass = getDeviceClass(product.slug);

  return (
    <div
      className={`product-visual relative grid min-w-0 overflow-hidden rounded-2xl bg-gradient-to-br ${product.imageTone} ${
        size === "large" ? "min-h-[360px]" : "min-h-[230px]"
      } place-items-center`}
      role="img"
      aria-label={`${product.name} product visual`}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_28%_18%,rgba(255,255,255,.9),transparent_24%),radial-gradient(circle_at_82%_74%,rgba(214,160,37,.28),transparent_30%)]" />
      {isAirPods ? (
        <div className="airpods-device">
          <span />
          <span />
          <i />
        </div>
      ) : isWatch ? (
        <div className="watch-device">
          <span />
          <i />
        </div>
      ) : isTablet ? (
        <div className="tablet-device">
          <span />
        </div>
      ) : (
        <div className={`phone-device ${modelClass}`}>
          <span className="dynamic-island" />
          <span className="screen-shine" />
          <span className="camera-stack"><i /><i /><i /></span>
        </div>
      )}
    </div>
  );
}

function getDeviceClass(slug: string) {
  if (slug.includes("16-pro-max")) return "phone-16-pro-max";
  if (slug.includes("16-pro")) return "phone-16-pro";
  if (slug.includes("15-pro-max")) return "phone-15-pro-max";
  if (slug.includes("iphone-15")) return "phone-15";
  if (slug.includes("14-pro-max")) return "phone-14-pro-max";
  if (slug.includes("13-pro-max")) return "phone-13-pro-max";
  if (slug.includes("12-pro-max")) return "phone-12-pro-max";
  if (slug.includes("11-pro-max")) return "phone-11-pro-max";
  return "phone-default";
}
