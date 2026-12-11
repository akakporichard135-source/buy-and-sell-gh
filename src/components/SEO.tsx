import { useEffect } from "react";
import { business } from "../config/business";

interface SEOProps {
  title: string;
  description: string;
  image?: string;
  type?: "website" | "product" | "article";
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
}

export function SEO({
  title,
  description,
  image = "/products/story/iphone-18-pro-clean-frame.webp",
  type = "website",
  jsonLd,
}: SEOProps) {
  const serializedJsonLd = jsonLd ? JSON.stringify(jsonLd) : "";

  useEffect(() => {
    const fullTitle = title.includes("Buy & Sell GH") ? title : `${title} | Buy & Sell GH`;
    const canonicalUrl = new URL(window.location.pathname, `${business.siteUrl}/`).href;
    const socialImageUrl = new URL(image, `${business.siteUrl}/`).href;
    document.title = fullTitle;
    setMeta("name", "description", description);
    setMeta("property", "og:title", fullTitle);
    setMeta("property", "og:description", description);
    setMeta("property", "og:type", type);
    setMeta("property", "og:url", canonicalUrl);
    setMeta("property", "og:image", socialImageUrl);
    setMeta("name", "twitter:card", "summary_large_image");
    setMeta("name", "twitter:title", fullTitle);
    setMeta("name", "twitter:description", description);
    setMeta("name", "twitter:url", canonicalUrl);
    setMeta("name", "twitter:image", socialImageUrl);

    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;

    const existingScripts = document.querySelectorAll('script[data-seo-jsonld="true"]');
    existingScripts.forEach((node) => node.remove());

    if (serializedJsonLd) {
      try {
        const parsed = JSON.parse(serializedJsonLd) as
          | Record<string, unknown>
          | Array<Record<string, unknown>>;
        const entries = Array.isArray(parsed) ? parsed : [parsed];
        entries.forEach((entry) => {
          const script = document.createElement("script");
          script.type = "application/ld+json";
          script.setAttribute("data-seo-jsonld", "true");
          script.textContent = JSON.stringify(entry);
          document.head.appendChild(script);
        });
      } catch {
        // Ignore malformed structured data
      }
    }

    return () => {
      document.querySelectorAll('script[data-seo-jsonld="true"]').forEach((node) => node.remove());
    };
  }, [title, description, image, type, serializedJsonLd]);

  return null;
}

function setMeta(attribute: "name" | "property", key: string, content: string) {
  let element = document.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.content = content;
}
