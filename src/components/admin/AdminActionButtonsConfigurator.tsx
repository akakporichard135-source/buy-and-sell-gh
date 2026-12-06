import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Link2,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { useMemo } from "react";
import { editorialStories } from "../../catalog/editorialStories";
import { getProductFamily, productBuyPath } from "../../catalog/productExperience";
import {
  getLearnMorePublicPath,
  HOMEPAGE_PRIORITY_LEARN_MORE_SLUGS,
  type LearnMoreContent,
} from "../../cms/learnMoreRepository";
import {
  isValidHomepageDestinationUrl,
  normalizeHomepageDestinationUrl,
} from "../../cms/homepageBuilderUtils";
import { getPublicOrigin } from "../../config/adminHost";
import type { Product } from "../../types/product";

export interface ActionButtonConfig {
  label: string;
  to: string;
}

export type ActionButtonMode = "both" | "learn-only" | "buy-only" | "none";

interface AdminActionButtonsConfiguratorProps {
  primary?: ActionButtonConfig;
  secondary?: ActionButtonConfig;
  products: Product[];
  campaignTitle?: string;
  productId?: string;
  primaryLabelTestId?: string;
  primaryToTestId?: string;
  secondaryLabelTestId?: string;
  secondaryToTestId?: string;
  onChange: (next: { primary: ActionButtonConfig; secondary?: ActionButtonConfig }) => void;
  onOpenLearnMoreEditor?: () => void;
}

export interface DestinationOption {
  id: string;
  label: string;
  value: string;
}

export const SPECIAL_PRODUCT_BUY_DESTINATIONS: DestinationOption[] = [
  {
    id: "apple-home-view",
    label: "Apple Home View — Smart Home Shop (/shop/buy-home-view)",
    value: "/shop/buy-home-view",
  },
];

export function buildProductBuyDestinations(products: Product[]): DestinationOption[] {
  const seenPaths = new Set<string>();
  const list: DestinationOption[] = [];

  for (const special of SPECIAL_PRODUCT_BUY_DESTINATIONS) {
    const key = special.value.toLowerCase();
    if (!seenPaths.has(key)) {
      seenPaths.add(key);
      list.push(special);
    }
  }

  for (const p of products) {
    if (p.archived) continue;
    const buyPath =
      p.mainWebsiteSection === "Others" || p.category === "Others"
        ? `/product/${p.slug}`
        : productBuyPath(getProductFamily(p), p.slug);
    const key = buyPath.toLowerCase();
    if (seenPaths.has(key)) continue;
    seenPaths.add(key);
    list.push({
      id: p.id,
      label: `${p.name} (${buyPath})`,
      value: buyPath,
    });
  }

  return list;
}

const CANONICAL_DESTINATION_ALIASES: Record<string, string> = {
  "/buy-home-view": "/shop/buy-home-view",
  "/shop/home-view": "/shop/buy-home-view",
  "/apple-home-view": "/learn-more/apple-home-view",
  "/macbook-neo": "/mac/macbook-neo",
  "/gifts": "/learn-more/gifts-they-will-love",
};

export function canonicalizeDestinationForMatching(raw?: string): string {
  let clean = String(raw || "").trim();
  if (!clean) return "";
  // Strip Buy & Sell GH production/preview origin if an absolute site URL was pasted
  clean = clean.replace(/^https?:\/\/(?:www\.|admin\.)?buyandsellgh\.com(?=\/|$)/i, "");
  // Drop query string and fragment when matching canonical structured routes
  const withoutHash = clean.split("#")[0];
  const pathOnly = withoutHash.split("?")[0].trim();
  if (!pathOnly) return "";
  const withLeadingSlash = pathOnly.startsWith("/") ? pathOnly : `/${pathOnly}`;
  const withoutTrailingSlash =
    withLeadingSlash.length > 1 ? withLeadingSlash.replace(/\/+$/, "") : withLeadingSlash;
  const lower = withoutTrailingSlash.toLowerCase();
  return CANONICAL_DESTINATION_ALIASES[lower] || lower;
}

export function resolveMatchingDropdownValue(
  currentTo: string | undefined,
  options: Array<{ value: string }>
): string {
  const canonicalTarget = canonicalizeDestinationForMatching(currentTo);
  if (!canonicalTarget) return "";
  const matched = options.find((opt) => {
    const optCanonical = canonicalizeDestinationForMatching(opt.value);
    return optCanonical === canonicalTarget;
  });
  return matched ? matched.value : "";
}

function buildPublicTestHref(raw?: string): string {
  const clean = String(raw || "").trim();
  if (!clean) return getPublicOrigin();
  if (/^https?:\/\//i.test(clean) || clean.startsWith("mailto:") || clean.startsWith("tel:")) {
    return clean;
  }
  const normalizedPath = clean.startsWith("/") ? clean : `/${clean}`;
  return `${getPublicOrigin()}${normalizedPath}`;
}

const SHOP_DESTINATIONS: Array<{ label: string; to: string }> = [
  { label: "Buy & Sell GH Store (/store)", to: "/store" },
  { label: "Shop Mac (/shop/buy-mac)", to: "/shop/buy-mac" },
  { label: "Shop iPad (/shop/buy-ipad)", to: "/shop/buy-ipad" },
  { label: "Shop iPhone (/shop/buy-iphone)", to: "/shop/buy-iphone" },
  { label: "Shop Apple Watch (/shop/buy-watch)", to: "/shop/buy-watch" },
  { label: "Shop AirPods (/shop/buy-airpods)", to: "/shop/buy-airpods" },
  { label: "Shop Accessories (/shop/buy-accessories)", to: "/shop/buy-accessories" },
  { label: "Mac Landing Page (/mac)", to: "/mac" },
  { label: "iPad Landing Page (/ipad)", to: "/ipad" },
  { label: "iPhone Landing Page (/iphone)", to: "/iphone" },
  { label: "Apple Watch Landing Page (/watch)", to: "/watch" },
  { label: "AirPods Landing Page (/airpods)", to: "/airpods" },
  { label: "Accessories Page (/accessories)", to: "/accessories" },
  { label: "Pre-Order / Device Request (/pre-order)", to: "/pre-order" },
  { label: "Gift Cards (/gift-cards)", to: "/gift-cards" },
  { label: "Trade-In & Sell (/sell-or-trade)", to: "/sell-or-trade" },
  { label: "Pay Small-Small Installments (/installment)", to: "/installment" },
  { label: "Special Offers (/offers)", to: "/offers" },
  { label: "Repairs (/repairs)", to: "/repairs" },
];

export function isValidDestinationUrl(raw?: string): boolean {
  return isValidHomepageDestinationUrl(raw);
}

export function normalizeDestinationUrl(raw?: string, fallback = "/store"): string {
  return normalizeHomepageDestinationUrl(raw, fallback);
}

function isLearnMoreAction(action?: ActionButtonConfig): boolean {
  if (!action) return false;
  const l = (action.label || "").toLowerCase();
  const to = (action.to || "").toLowerCase();
  return (
    l.includes("learn") ||
    l.includes("explore") ||
    to.startsWith("/learn-more/") ||
    /^\/(mac|ipad|iphone|watch|airpods)\/[a-z0-9-]+$/i.test(to)
  );
}

function inferButtonMode(
  primary?: ActionButtonConfig,
  secondary?: ActionButtonConfig
): ActionButtonMode {
  const hasPrimary = Boolean(primary?.label?.trim());
  const hasSecondary = Boolean(secondary?.label?.trim());
  if (!hasPrimary && !hasSecondary) return "none";
  if (hasPrimary && hasSecondary) return "both";
  const solo = hasPrimary ? primary : secondary;
  return isLearnMoreAction(solo) ? "learn-only" : "buy-only";
}

export function AdminActionButtonsConfigurator({
  primary,
  secondary,
  products,
  campaignTitle,
  productId,
  primaryLabelTestId,
  primaryToTestId,
  secondaryLabelTestId,
  secondaryToTestId,
  onChange,
  onOpenLearnMoreEditor,
}: AdminActionButtonsConfiguratorProps) {
  const safePrimary: ActionButtonConfig = primary || { label: "", to: "" };
  const mode = inferButtonMode(primary, secondary);

  const learnMoreOptions = useMemo(() => {
    const entries = Object.values(editorialStories).map((story) => {
      const dummy: LearnMoreContent = { kind: "editorial", story, sections: [] };
      const path = getLearnMorePublicPath(dummy);
      const priorityIdx = HOMEPAGE_PRIORITY_LEARN_MORE_SLUGS.indexOf(story.slug);
      return {
        slug: story.slug,
        label:
          priorityIdx >= 0
            ? `★ #${priorityIdx + 1} ${story.name} (${path})`
            : `${story.name} (${path})`,
        path,
        value: path,
        priority: priorityIdx >= 0 ? priorityIdx : 999,
      };
    });
    return entries.sort((a, b) => a.priority - b.priority || a.label.localeCompare(b.label));
  }, []);

  const productBuyOptions = useMemo(
    () => buildProductBuyDestinations(products),
    [products]
  );

  const shopDestinationOptions = useMemo(
    () => SHOP_DESTINATIONS.map((dest) => ({ id: dest.to, label: dest.label, value: dest.to })),
    []
  );

  const selectedPrimaryLearnMore = useMemo(
    () => resolveMatchingDropdownValue(safePrimary.to, learnMoreOptions),
    [safePrimary.to, learnMoreOptions]
  );
  const selectedPrimaryProductBuy = useMemo(
    () => resolveMatchingDropdownValue(safePrimary.to, productBuyOptions),
    [safePrimary.to, productBuyOptions]
  );
  const selectedPrimaryShopRoute = useMemo(
    () =>
      selectedPrimaryProductBuy || selectedPrimaryLearnMore
        ? ""
        : resolveMatchingDropdownValue(safePrimary.to, shopDestinationOptions),
    [safePrimary.to, shopDestinationOptions, selectedPrimaryProductBuy, selectedPrimaryLearnMore]
  );

  const selectedSecondaryProductBuy = useMemo(
    () => resolveMatchingDropdownValue(secondary?.to, productBuyOptions),
    [secondary?.to, productBuyOptions]
  );
  const selectedSecondaryLearnMore = useMemo(
    () => resolveMatchingDropdownValue(secondary?.to, learnMoreOptions),
    [secondary?.to, learnMoreOptions]
  );
  const selectedSecondaryShopRoute = useMemo(
    () =>
      selectedSecondaryProductBuy || selectedSecondaryLearnMore
        ? ""
        : resolveMatchingDropdownValue(secondary?.to, shopDestinationOptions),
    [
      secondary?.to,
      shopDestinationOptions,
      selectedSecondaryProductBuy,
      selectedSecondaryLearnMore,
    ]
  );

  const linkedProduct = useMemo(() => {
    if (productId) {
      const byId = products.find((p) => p.id === productId || p.slug === productId);
      if (byId) return byId;
    }
    return undefined;
  }, [productId, products]);

  const defaultBuyPath = useMemo(() => {
    if (linkedProduct) {
      return productBuyPath(getProductFamily(linkedProduct), linkedProduct.slug);
    }
    return "/store";
  }, [linkedProduct]);

  const defaultLearnPath = useMemo(() => {
    const slugCandidate = (linkedProduct?.slug || campaignTitle || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (slugCandidate && editorialStories[slugCandidate]) {
      return getLearnMorePublicPath({
        kind: "editorial",
        story: editorialStories[slugCandidate],
        sections: [],
      });
    }
    return slugCandidate ? `/learn-more/${slugCandidate}` : "/learn-more/iphone";
  }, [linkedProduct, campaignTitle]);

  const applyMode = (nextMode: ActionButtonMode) => {
    if (nextMode === "none") {
      onChange({ primary: { label: "", to: "" }, secondary: undefined });
      return;
    }
    if (nextMode === "learn-only") {
      const existingLearn = isLearnMoreAction(primary)
        ? primary
        : isLearnMoreAction(secondary)
        ? secondary
        : null;
      onChange({
        primary: {
          label: existingLearn?.label || "Learn more",
          to: isValidDestinationUrl(existingLearn?.to) ? existingLearn!.to : defaultLearnPath,
        },
        secondary: undefined,
      });
      return;
    }
    if (nextMode === "buy-only") {
      const existingBuy =
        primary?.label && !isLearnMoreAction(primary)
          ? primary
          : secondary?.label && !isLearnMoreAction(secondary)
          ? secondary
          : null;
      onChange({
        primary: {
          label: existingBuy?.label || "Buy",
          to: isValidDestinationUrl(existingBuy?.to) ? existingBuy!.to : defaultBuyPath,
        },
        secondary: undefined,
      });
      return;
    }
    // both
    const existingLearn = isLearnMoreAction(primary)
      ? primary
      : isLearnMoreAction(secondary)
      ? secondary
      : null;
    const existingBuy =
      primary?.label && !isLearnMoreAction(primary)
        ? primary
        : secondary?.label && !isLearnMoreAction(secondary)
        ? secondary
        : null;
    onChange({
      primary: {
        label: existingLearn?.label || "Learn more",
        to: isValidDestinationUrl(existingLearn?.to) ? existingLearn!.to : defaultLearnPath,
      },
      secondary: {
        label: existingBuy?.label || "Buy",
        to: isValidDestinationUrl(existingBuy?.to) ? existingBuy!.to : defaultBuyPath,
      },
    });
  };

  const handleSwapButtons = () => {
    if (!secondary?.label) return;
    onChange({
      primary: { ...secondary },
      secondary: { ...safePrimary },
    });
  };

  const primaryInvalid = Boolean(safePrimary.label?.trim() && !isValidDestinationUrl(safePrimary.to));
  const secondaryInvalid = Boolean(
    secondary?.label?.trim() && !isValidDestinationUrl(secondary?.to)
  );

  return (
    <div
      className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
      data-testid="admin-action-buttons-configurator"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles size={14} className="text-[#c59618]" />
          <span className="text-xs font-bold text-slate-900">
            Action Buttons &amp; Destinations
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: "both", label: "Buy & Learn More" },
              { id: "learn-only", label: "Learn More Only" },
              { id: "buy-only", label: "Buy Only" },
              { id: "none", label: "No Buttons" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => applyMode(opt.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition border ${
                mode === opt.id
                  ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                  : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {mode === "none" ? (
        <p className="text-[11px] text-slate-500">
          Buttons are hidden for this section. Select any button mode above to enable Buy or Learn More actions.
        </p>
      ) : (
        <div className="space-y-3">
          {/* Primary Button Editor */}
          <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Link2 size={12} className="text-[#c59618]" />
                  Primary Button
                </span>
                {(selectedPrimaryLearnMore || selectedPrimaryProductBuy || selectedPrimaryShopRoute) && (
                  <span className="px-2 py-0.5 rounded-full bg-[#fbf8ef] border border-[#d4af37]/60 text-[10px] font-bold text-[#8c6411]">
                    {selectedPrimaryProductBuy
                      ? "Product Buy Page"
                      : selectedPrimaryLearnMore
                      ? "Learn More Page"
                      : "Store / Shop Route"}
                  </span>
                )}
              </div>
              {secondary?.label ? (
                <button
                  type="button"
                  onClick={handleSwapButtons}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
                  title="Swap Primary and Secondary button order"
                >
                  <ArrowLeftRight size={11} />
                  <span>Swap Order</span>
                </button>
              ) : null}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                data-testid={primaryLabelTestId}
                value={safePrimary.label}
                onChange={(e) =>
                  onChange({
                    primary: { ...safePrimary, label: e.target.value },
                    secondary,
                  })
                }
                placeholder="Button Label (e.g. Learn more or Buy)"
                className="p-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-900"
              />
              <input
                type="text"
                data-testid={primaryToTestId}
                value={safePrimary.to}
                onChange={(e) =>
                  onChange({
                    primary: { ...safePrimary, to: e.target.value },
                    secondary,
                  })
                }
                placeholder="/mac/macbook-neo or /shop/buy-mac/macbook-neo"
                className={`p-2 rounded-lg border bg-white font-mono text-[11px] ${
                  primaryInvalid ? "border-rose-400 bg-rose-50/40" : "border-slate-200"
                }`}
              />
            </div>

            {/* Structured Pickers for Primary */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-1">
              <select
                aria-label="Pick Learn More page for primary button"
                data-testid={primaryToTestId ? `${primaryToTestId}-learn-more-select` : undefined}
                value={selectedPrimaryLearnMore}
                onChange={(e) => {
                  const nextTo = e.target.value;
                  if (!nextTo) return;
                  onChange({
                    primary: {
                      label: safePrimary.label || "Learn more",
                      to: nextTo,
                    },
                    secondary,
                  });
                }}
                className={`p-1.5 rounded-lg border text-[11px] font-semibold transition ${
                  selectedPrimaryLearnMore
                    ? "border-[#d4af37] bg-[#fbf8ef] text-slate-900"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                <option value="">↳ Pick Learn More Page...</option>
                {learnMoreOptions.map((opt) => (
                  <option key={opt.slug} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Pick Product Buy page for primary button"
                data-testid={primaryToTestId ? `${primaryToTestId}-product-buy-select` : undefined}
                value={selectedPrimaryProductBuy}
                onChange={(e) => {
                  const nextTo = e.target.value;
                  if (!nextTo) return;
                  onChange({
                    primary: {
                      label: safePrimary.label || "Buy",
                      to: nextTo,
                    },
                    secondary,
                  });
                }}
                className={`p-1.5 rounded-lg border text-[11px] font-semibold transition ${
                  selectedPrimaryProductBuy
                    ? "border-[#d4af37] bg-[#fbf8ef] text-slate-900"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                <option value="">↳ Pick Product Buy Page...</option>
                {productBuyOptions.map((opt) => (
                  <option key={opt.id} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Pick Store or Category destination for primary button"
                data-testid={primaryToTestId ? `${primaryToTestId}-shop-route-select` : undefined}
                value={selectedPrimaryShopRoute}
                onChange={(e) => {
                  const nextTo = e.target.value;
                  if (!nextTo) return;
                  onChange({
                    primary: {
                      label: safePrimary.label || "Shop now",
                      to: nextTo,
                    },
                    secondary,
                  });
                }}
                className={`p-1.5 rounded-lg border text-[11px] font-semibold transition ${
                  selectedPrimaryShopRoute
                    ? "border-[#d4af37] bg-[#fbf8ef] text-slate-900"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                <option value="">↳ Pick Store / Shop Route...</option>
                {shopDestinationOptions.map((dest) => (
                  <option key={dest.id} value={dest.value}>
                    {dest.label}
                  </option>
                ))}
              </select>
            </div>

            {primaryInvalid && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-800">
                <span className="flex items-center gap-1.5">
                  <AlertTriangle size={13} className="shrink-0" />
                  Invalid URL &ldquo;{safePrimary.to}&rdquo; — paths must start with <code>/</code> and contain no spaces.
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      primary: {
                        ...safePrimary,
                        to: normalizeDestinationUrl(
                          safePrimary.to,
                          isLearnMoreAction(safePrimary) ? defaultLearnPath : defaultBuyPath
                        ),
                      },
                      secondary,
                    })
                  }
                  className="rounded bg-rose-700 px-2 py-0.5 text-[10px] font-bold text-white shrink-0"
                >
                  Fix URL
                </button>
              </div>
            )}
          </div>

          {/* Secondary Button Editor (when mode === "both") */}
          {mode === "both" && (
            <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <ShoppingBag size={12} className="text-[#c59618]" />
                  Secondary Button
                </span>
                {(selectedSecondaryProductBuy || selectedSecondaryLearnMore || selectedSecondaryShopRoute) && (
                  <span className="px-2 py-0.5 rounded-full bg-[#fbf8ef] border border-[#d4af37]/60 text-[10px] font-bold text-[#8c6411]">
                    {selectedSecondaryProductBuy
                      ? "Product Buy Page"
                      : selectedSecondaryLearnMore
                      ? "Learn More Page"
                      : "Store / Shop Route"}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  data-testid={secondaryLabelTestId}
                  value={secondary?.label || ""}
                  onChange={(e) => {
                    const label = e.target.value;
                    onChange({
                      primary: safePrimary,
                      secondary: label
                        ? { label, to: secondary?.to || defaultBuyPath }
                        : undefined,
                    });
                  }}
                  placeholder="Button Label (e.g. Buy or Learn more)"
                  className="p-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                />
                <input
                  type="text"
                  data-testid={secondaryToTestId}
                  value={secondary?.to || ""}
                  onChange={(e) =>
                    onChange({
                      primary: safePrimary,
                      secondary: {
                        label: secondary?.label || "Buy",
                        to: e.target.value,
                      },
                    })
                  }
                  placeholder="/shop/buy-mac/macbook-neo"
                  className={`p-2 rounded-lg border bg-white font-mono text-[11px] ${
                    secondaryInvalid ? "border-rose-400 bg-rose-50/40" : "border-slate-200"
                  }`}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-1">
                <select
                  aria-label="Pick Product Buy page for secondary button"
                  data-testid={secondaryToTestId ? `${secondaryToTestId}-product-buy-select` : undefined}
                  value={selectedSecondaryProductBuy}
                  onChange={(e) => {
                    const nextTo = e.target.value;
                    if (!nextTo) return;
                    onChange({
                      primary: safePrimary,
                      secondary: {
                        label: secondary?.label || "Buy",
                        to: nextTo,
                      },
                    });
                  }}
                  className={`p-1.5 rounded-lg border text-[11px] font-semibold transition ${
                    selectedSecondaryProductBuy
                      ? "border-[#d4af37] bg-[#fbf8ef] text-slate-900"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  <option value="">↳ Pick Product Buy Page...</option>
                  {productBuyOptions.map((opt) => (
                    <option key={opt.id} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Pick Learn More page for secondary button"
                  data-testid={secondaryToTestId ? `${secondaryToTestId}-learn-more-select` : undefined}
                  value={selectedSecondaryLearnMore}
                  onChange={(e) => {
                    const nextTo = e.target.value;
                    if (!nextTo) return;
                    onChange({
                      primary: safePrimary,
                      secondary: {
                        label: secondary?.label || "Learn more",
                        to: nextTo,
                      },
                    });
                  }}
                  className={`p-1.5 rounded-lg border text-[11px] font-semibold transition ${
                    selectedSecondaryLearnMore
                      ? "border-[#d4af37] bg-[#fbf8ef] text-slate-900"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  <option value="">↳ Pick Learn More Page...</option>
                  {learnMoreOptions.map((opt) => (
                    <option key={opt.slug} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Pick Store or Shop route for secondary button"
                  data-testid={secondaryToTestId ? `${secondaryToTestId}-shop-route-select` : undefined}
                  value={selectedSecondaryShopRoute}
                  onChange={(e) => {
                    const nextTo = e.target.value;
                    if (!nextTo) return;
                    onChange({
                      primary: safePrimary,
                      secondary: {
                        label: secondary?.label || "Shop",
                        to: nextTo,
                      },
                    });
                  }}
                  className={`p-1.5 rounded-lg border text-[11px] font-semibold transition ${
                    selectedSecondaryShopRoute
                      ? "border-[#d4af37] bg-[#fbf8ef] text-slate-900"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  <option value="">↳ Pick Store / Shop Route...</option>
                  {shopDestinationOptions.map((dest) => (
                    <option key={dest.id} value={dest.value}>
                      {dest.label}
                    </option>
                  ))}
                </select>
              </div>

              {secondaryInvalid && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-800">
                  <span className="flex items-center gap-1.5">
                    <AlertTriangle size={13} className="shrink-0" />
                    Invalid URL &ldquo;{secondary?.to}&rdquo; — paths must start with <code>/</code> and contain no spaces.
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        primary: safePrimary,
                        secondary: {
                          label: secondary?.label || "Buy",
                          to: normalizeDestinationUrl(
                            secondary?.to,
                            isLearnMoreAction(secondary) ? defaultLearnPath : defaultBuyPath
                          ),
                        },
                      })
                    }
                    className="rounded bg-rose-700 px-2 py-0.5 text-[10px] font-bold text-white shrink-0"
                  >
                    Fix URL
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Status & Quick Link Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            {!primaryInvalid && !secondaryInvalid ? (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                <CheckCircle2 size={13} />
                All button destinations valid
              </span>
            ) : (
              <span className="font-semibold text-rose-700">
                Please fix highlighted destination URLs before publishing
              </span>
            )}

            <div className="flex items-center gap-2">
              {onOpenLearnMoreEditor && (
                <button
                  type="button"
                  onClick={onOpenLearnMoreEditor}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 font-bold text-amber-900 hover:bg-amber-100"
                >
                  <BookOpen size={12} />
                  <span>Edit / Create Learn More Page</span>
                </button>
              )}
              {isValidDestinationUrl(safePrimary.to) && (
                <a
                  href={buildPublicTestHref(safePrimary.to)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 font-semibold"
                >
                  <span>Test Primary</span>
                  <ExternalLink size={11} />
                </a>
              )}
              {secondary?.label && isValidDestinationUrl(secondary.to) && (
                <a
                  href={buildPublicTestHref(secondary.to)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 font-semibold"
                >
                  <span>Test Secondary</span>
                  <ExternalLink size={11} />
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
