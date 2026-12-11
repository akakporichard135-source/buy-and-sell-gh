import type { EditorialStory } from "../catalog/editorialStories";
import { business } from "../config/business";
import type { Product, ProductCondition, ProductVariant } from "../types/product";

function absoluteUrl(pathOrUrl?: string): string | undefined {
  if (!pathOrUrl) return undefined;
  const trimmed = pathOrUrl.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  try {
    return new URL(trimmed, `${business.siteUrl}/`).href;
  } catch {
    return undefined;
  }
}

function schemaCondition(condition?: ProductCondition | string): string {
  const c = (condition || "").toLowerCase();
  if (c.includes("uk used") || c.includes("used") || c.includes("excellent") || c.includes("very good")) {
    return "https://schema.org/UsedCondition";
  }
  return "https://schema.org/NewCondition";
}

function schemaAvailability(available?: boolean, stockStatus?: string, stockQty?: number): string {
  const s = (stockStatus || "").toLowerCase();
  if (available === false || s === "out of stock" || s === "sold" || (typeof stockQty === "number" && stockQty <= 0 && s !== "in stock")) {
    return "https://schema.org/OutOfStock";
  }
  if (s === "low stock") {
    return "https://schema.org/LimitedAvailability";
  }
  return "https://schema.org/InStock";
}

export function buildStoreOrganizationJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "ElectronicsStore",
    name: business.name,
    url: business.siteUrl,
    telephone: business.phones[0],
    description: `${business.name} — ${business.tagline} Authentic Brand New and verified UK Used Apple devices in Accra, Ghana.`,
    priceRange: "GH₵",
    address: {
      "@type": "PostalAddress",
      streetAddress: business.address,
      addressLocality: "Accra",
      addressCountry: "GH",
    },
    sameAs: [business.social.instagram, business.social.tiktok].filter(Boolean),
  };
}

export function buildFaqJsonLd(
  items: Array<{ question: string; answer: string }>
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function buildLearnMoreJsonLd(
  story: EditorialStory,
  canonicalPath: string,
  heroImageSrc?: string
): Array<Record<string, unknown>> {
  const pageUrl = absoluteUrl(canonicalPath) || `${business.siteUrl}/${story.slug}`;
  const imageUrl = absoluteUrl(heroImageSrc || story.hero?.src);

  const breadcrumb: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: business.siteUrl,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: story.name,
        item: pageUrl,
      },
    ],
  };

  const webPage: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: `${story.name} | ${business.name}`,
    description: story.introText || story.tagline,
    url: pageUrl,
    ...(imageUrl ? { primaryImageOfPage: { "@type": "ImageObject", url: imageUrl } } : {}),
    isPartOf: {
      "@type": "WebSite",
      name: business.name,
      url: business.siteUrl,
    },
  };

  return [breadcrumb, webPage];
}

export interface ProductVariantSchemaOptions {
  canonicalPath: string;
  resolveImageForColor?: (color?: string) => string | undefined;
}

/**
 * Builds Google-compliant ProductGroup + hasVariant structured data for products
 * with colour or configuration variants, or standalone Product JSON-LD for single-SKU items.
 * Follows: https://developers.google.com/search/docs/appearance/structured-data/product-variants
 */
export function buildProductVariantsJsonLd(
  product: Product,
  options: ProductVariantSchemaOptions
): Record<string, unknown> {
  const baseUrl = absoluteUrl(options.canonicalPath) || `${business.siteUrl}/product/${product.slug}`;
  const fallbackImage = absoluteUrl(
    options.resolveImageForColor?.(product.defaultColor || product.colors?.[0]) ||
      product.thumbnail ||
      product.images?.[0]?.src
  );

  const colours = Array.from(
    new Set((product.colors || []).map((c) => c.trim()).filter(Boolean))
  );
  const rawVariants: ProductVariant[] = Array.isArray(product.variants) ? product.variants : [];
  const storages = Array.from(
    new Set((product.storage || []).map((s) => s.trim()).filter(Boolean))
  );

  const hasMultipleColours = colours.length > 1;
  const hasMultipleConfigs = rawVariants.length > 1 || storages.length > 1;
  const isVariantGroup = hasMultipleColours || hasMultipleConfigs;

  if (!isVariantGroup) {
    const activeVariant = rawVariants[0];
    const price = activeVariant?.price ?? product.price;
    const isPriced = typeof price === "number" && price > 0 && !product.priceOnRequest;

    return {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      sku: activeVariant?.sku || product.slug,
      description: product.shortDescription || product.description || product.name,
      ...(fallbackImage ? { image: [fallbackImage] } : {}),
      brand: {
        "@type": "Brand",
        name: product.brand || "Apple",
      },
      ...(colours[0] ? { color: colours[0] } : {}),
      ...(storages[0] ? { size: storages[0] } : {}),
      itemCondition: schemaCondition(activeVariant?.condition || product.condition),
      offers: {
        "@type": "Offer",
        url: baseUrl,
        priceCurrency: "GHS",
        ...(isPriced ? { price } : {}),
        availability: schemaAvailability(
          activeVariant?.available ?? product.available,
          activeVariant?.stockStatus || product.stockStatus,
          activeVariant?.stockQuantity ?? product.stockQuantity
        ),
        itemCondition: schemaCondition(activeVariant?.condition || product.condition),
        seller: {
          "@type": "Organization",
          name: business.name,
        },
      },
    };
  }

  const variesBy: string[] = [];
  if (hasMultipleColours) variesBy.push("https://schema.org/color");
  if (hasMultipleConfigs) variesBy.push("https://schema.org/size");

  const hasVariant: Array<Record<string, unknown>> = [];
  const effectiveColours = colours.length > 0 ? colours : [product.defaultColor || ""];
  const effectiveConfigs: Array<{
    sku: string;
    label: string;
    size?: string;
    price: number;
    condition: ProductCondition;
    available?: boolean;
    stockStatus: string;
    stockQuantity: number;
  }> =
    rawVariants.length > 0
      ? rawVariants.map((v, idx) => ({
          sku: v.sku || `${product.slug}-v${idx + 1}`,
          label: v.title || [v.screenSize, v.chip, v.memory, v.storage].filter(Boolean).join(" "),
          size: [v.screenSize, v.storage, v.memory].filter(Boolean).join(" / ") || v.title,
          price: v.price > 0 ? v.price : product.price,
          condition: v.condition || product.condition,
          available: v.available,
          stockStatus: v.stockStatus || product.stockStatus,
          stockQuantity: v.stockQuantity ?? product.stockQuantity,
        }))
      : storages.length > 0
      ? storages.map((st, idx) => ({
          sku: `${product.slug}-${st.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${idx + 1}`,
          label: st,
          size: st,
          price: product.price,
          condition: product.condition,
          available: product.available,
          stockStatus: product.stockStatus,
          stockQuantity: product.stockQuantity,
        }))
      : [
          {
            sku: product.slug,
            label: "",
            size: undefined,
            price: product.price,
            condition: product.condition,
            available: product.available,
            stockStatus: product.stockStatus,
            stockQuantity: product.stockQuantity,
          },
        ];

  // Cap total emitted variant nodes at 48 to keep script payload compact and fast
  outer: for (const color of effectiveColours) {
    const colorSlug = color ? color.toLowerCase().replace(/[^a-z0-9]+/g, "-") : "";
    const colorImg = absoluteUrl(options.resolveImageForColor?.(color || undefined)) || fallbackImage;

    for (const cfg of effectiveConfigs) {
      if (hasVariant.length >= 48) break outer;
      const variantSku = colorSlug ? `${cfg.sku}-${colorSlug}` : cfg.sku;
      const variantName = [product.name, cfg.label, color].filter(Boolean).join(" — ");
      const variantUrl = color
        ? `${baseUrl}${baseUrl.includes("?") ? "&" : "?"}color=${encodeURIComponent(color)}`
        : baseUrl;
      const isPriced = typeof cfg.price === "number" && cfg.price > 0 && !product.priceOnRequest;

      hasVariant.push({
        "@type": "Product",
        sku: variantSku,
        name: variantName,
        ...(color ? { color } : {}),
        ...(cfg.size ? { size: cfg.size } : {}),
        ...(colorImg ? { image: [colorImg] } : {}),
        itemCondition: schemaCondition(cfg.condition),
        offers: {
          "@type": "Offer",
          url: variantUrl,
          priceCurrency: "GHS",
          ...(isPriced ? { price: cfg.price } : {}),
          availability: schemaAvailability(cfg.available, cfg.stockStatus, cfg.stockQuantity),
          itemCondition: schemaCondition(cfg.condition),
          seller: {
            "@type": "Organization",
            name: business.name,
          },
        },
      });
    }
  }

  return {
    "@context": "https://schema.org",
    "@type": "ProductGroup",
    name: product.name,
    description: product.shortDescription || product.description || product.name,
    url: baseUrl,
    productGroupID: product.slug,
    ...(fallbackImage ? { image: [fallbackImage] } : {}),
    brand: {
      "@type": "Brand",
      name: product.brand || "Apple",
    },
    ...(variesBy.length > 0 ? { variesBy } : {}),
    hasVariant,
  };
}
