import assert from "node:assert/strict";
import { readFile, readdir, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const projectRoot = process.cwd();

async function bundle(entry, outfile) {
  await build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node20",
    jsx: "automatic",
    loader: { ".webp": "text", ".png": "text", ".jpg": "text", ".jpeg": "text", ".svg": "text", ".avif": "text" },
    logLevel: "silent",
  });
  return import(pathToFileURL(outfile).href);
}

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const read = (rel) => readFile(path.join(projectRoot, rel), "utf8");

// A currency amount or currency marker: "GH₵ 19,400", "GHS 22,000", "From GH₵", bare 4+ digit amounts.
const PRICE_PATTERN = /GH[₵C]|GHS|\bFrom\b|\d{1,3}(,\d{3})+|\b\d{4,}\b/i;

function makeProduct(overrides = {}) {
  return {
    id: "iphone-18-pro-max",
    slug: "iphone-18-pro-max",
    name: "iPhone 18 Pro Max",
    category: "iPhones",
    brand: "Apple",
    model: "iPhone 18 Pro Max",
    condition: "Brand New",
    price: 19400,
    priceOnRequest: false,
    stockStatus: "In Stock",
    stockQuantity: 4,
    available: true,
    storage: ["256GB", "512GB"],
    colors: ["Deep Burgundy"],
    images: [{ src: "/products/test.png", alt: "test" }],
    specs: [],
    box: [],
    variants: [
      { id: "v-1", storage: "512GB", color: "Deep Burgundy", price: 19400, previousPrice: 21000, stockQuantity: 2, available: true },
      { id: "v-2", storage: "512GB", color: "Deep Burgundy", price: 22000, stockQuantity: 2, available: true },
    ],
    ...overrides,
  };
}

export async function testHomepagePriceHiding() {
  console.log("Running Homepage-only price hiding & non-homepage price preservation tests...");
  const outdir = await mkdtemp(path.join(os.tmpdir(), "buysell-homepage-prices-"));

  try {
    // =========================================================================
    // 1. BEHAVIOUR: homepage availability label is price-free
    // =========================================================================
    const homeMod = await bundle(
      path.join(projectRoot, "src/utils/homepagePricing.ts"),
      path.join(outdir, "homepagePricing.mjs")
    );
    const pricingMod = await bundle(
      path.join(projectRoot, "src/utils/productPricing.ts"),
      path.join(outdir, "productPricing.mjs")
    );
    const { resolveHomepageAvailabilityLabel, HOMEPAGE_SHOW_PRODUCT_PRICES } = homeMod;

    assert.equal(HOMEPAGE_SHOW_PRODUCT_PRICES, false, "Homepage price policy switch is off");

    // Purchasable product: homepage renders nothing (no price, no label).
    const inStock = makeProduct();
    assert.equal(resolveHomepageAvailabilityLabel(inStock), null, "In-stock product shows NO price and NO label on the homepage");

    // Category with several priced variants / previous price: still nothing.
    const withSale = makeProduct({ stockStatus: "Low Stock", stockQuantity: 1 });
    assert.equal(resolveHomepageAvailabilityLabel(withSale), null, "Sale / previous-price product shows nothing on the homepage");

    // Out of stock: keeps badge + "Contact for Price" but NEVER a currency amount.
    const oos = makeProduct({
      id: "iphone-18-pro",
      slug: "iphone-18-pro",
      name: "iPhone 18 Pro",
      stockStatus: "Out of Stock",
      stockQuantity: 0,
      variants: [{ id: "v-x", storage: "256GB", color: "Silver", price: 18500, stockQuantity: 0, available: false }],
    });
    const oosLabel = resolveHomepageAvailabilityLabel(oos);
    assert.ok(oosLabel, "Out-of-stock product keeps an availability label on the homepage");
    assert.equal(oosLabel.badge, "Out of Stock");
    assert.equal(oosLabel.text, "Contact for Price");
    assert.equal(oosLabel.isOutOfStock, true);

    // Sold.
    const sold = makeProduct({ stockStatus: "Sold", stockQuantity: 0, variants: [] });
    const soldLabel = resolveHomepageAvailabilityLabel(sold);
    assert.equal(soldLabel.badge, "Sold");
    assert.equal(soldLabel.text, "Contact for Price");

    // Pre-order destination keeps the Pre-order label.
    const preOrderLabel = resolveHomepageAvailabilityLabel(oos, { isPreOrder: true });
    assert.equal(preOrderLabel.badge, "Pre-order");
    assert.equal(preOrderLabel.text, "Pre-order · Contact for Price");

    // Enquiry-only product keeps "Contact for Price".
    const enquiry = makeProduct({ id: "mac-mini", slug: "mac-mini", price: 0, priceOnRequest: true, variants: [] });
    const enquiryLabel = resolveHomepageAvailabilityLabel(enquiry);
    assert.equal(enquiryLabel.text, "Contact for Price");

    // Hard guarantee across every state: no label ever contains a price/amount.
    for (const [name, label] of Object.entries({ oosLabel, soldLabel, preOrderLabel, enquiryLabel })) {
      assert.doesNotMatch(`${label.badge ?? ""} ${label.text}`, PRICE_PATTERN, `${name} contains no price or currency amount`);
    }

    // =========================================================================
    // 2. BEHAVIOUR: shared pricing logic is UNCHANGED for every other page
    // =========================================================================
    assert.equal(pricingMod.resolveStorefrontCardPrice(inStock).priceText, "From GH₵ 19,400", "Store/category cards still show the correct starting price");
    assert.equal(pricingMod.getCardPriceDisplay(inStock).current, "From GH₵ 19,400", "getCardPriceDisplay unchanged (search, UK Used, category pages)");
    assert.equal(pricingMod.getCardPriceDisplay(inStock).previous, "GH₵ 21,000", "Previous price still computed for non-homepage cards");
    assert.equal(pricingMod.formatPrice(22000), "GH₵ 22,000", "formatPrice unchanged");
    const configured = pricingMod.resolveConfiguredPrice(inStock, { storage: "512GB", color: "Deep Burgundy" });
    assert.ok(configured.price > 0, "Configurator/PDP configured price still resolves");
    assert.equal(pricingMod.resolveStorefrontCardPrice(oos).statusWithPrice, "Out of Stock · Contact for Price", "Non-homepage unavailable status text unchanged");

    // =========================================================================
    // 3. SOURCE: the two homepage files render no product price
    // =========================================================================
    const homePageSrc = await read("src/pages/HomePage.tsx");
    const rendererSrc = await read("src/components/homepage/HomepageSectionRenderer.tsx");
    const forbiddenInHomepage = [
      /resolveStorefrontCardPrice/,
      /getCardPriceDisplay/,
      /resolveConfiguredPrice/,
      /formatPrice\b/,
      /formatGhs/,
      /previousPriceText/,
      /\.priceText/,
      /categoryPriceText/,
      /resolveCategoryStartingPriceText/,
      /productPricing/,
      /home-ref-price-old/,
      /apple-modular-price-old/,
      /apple-modular-product-card__price-old/,
      /modular-shelf-price"/,
      /modular-hero-price"/,
      /modular-tile-price"/,
      /home-campaign-price"/,
      /\$\{product\.price/,
      /\{product\.price/,
      /GH₵\s*\$?\{/,
    ];
    for (const [file, src] of [["HomePage.tsx", homePageSrc], ["HomepageSectionRenderer.tsx", rendererSrc]]) {
      for (const pattern of forbiddenInHomepage) {
        assert.doesNotMatch(src, pattern, `${file} must not render product prices (matched ${pattern})`);
      }
      assert.match(src, /resolveHomepageAvailabilityLabel/, `${file} uses the price-free homepage availability helper`);
    }
    assert.match(homePageSrc, /home-campaign-availability/, "HomePage keeps availability labels");
    assert.match(rendererSrc, /modular-shelf-availability/, "Modular shelves keep availability labels");
    assert.match(rendererSrc, /apple-modular-product-card__footer--actions-only/, "Modular shelf footer collapses cleanly when no label is shown (no empty gap)");

    // Names, images, badges and buttons are preserved.
    assert.match(rendererSrc, /apple-modular-product-card__title/, "Shelf product names preserved");
    assert.match(rendererSrc, /apple-modular-product-card__media/, "Shelf product images preserved");
    assert.match(rendererSrc, /apple-modular-product-card__buy/, "Shelf Buy/Enquire buttons preserved");
    assert.match(homePageSrc, /CampaignActions/, "Homepage hero/tile CTAs preserved");

    // The enquiry WhatsApp message must not leak a price either.
    assert.doesNotMatch(rendererSrc, /I am interested in \$\{product\.name\} \(\$\{/, "Shelf WhatsApp enquiry text contains no price");

    // =========================================================================
    // 4. SCOPE: the homepage helper is imported ONLY by the homepage
    // =========================================================================
    const importers = [];
    for (const file of await walk(path.join(projectRoot, "src"))) {
      if (file.endsWith(path.join("utils", "homepagePricing.ts"))) continue;
      const src = await readFile(file, "utf8");
      if (/homepagePricing/.test(src)) importers.push(path.relative(projectRoot, file));
    }
    assert.deepEqual(
      importers.sort(),
      ["src/components/homepage/HomepageSectionRenderer.tsx", "src/pages/HomePage.tsx"],
      "homepagePricing is used only by the two homepage files"
    );

    const sharedPricingSrc = await read("src/utils/productPricing.ts");
    assert.doesNotMatch(sharedPricingSrc, /homepage/i, "Shared pricing module carries no homepage-specific behaviour");
    assert.match(sharedPricingSrc, /export function resolveStorefrontCardPrice/, "Shared storefront price resolver still exported");
    assert.match(sharedPricingSrc, /export function getCardPriceDisplay/, "Shared card price display still exported");

    // =========================================================================
    // 5. SOURCE: prices remain on every non-homepage surface
    // =========================================================================
    const pricedSurfaces = [
      ["src/components/store/StoreLatestCarousel.tsx", /resolveStorefrontCardPrice/, "Store 'The latest.'"],
      ["src/components/store/StoreEditorialAndProductTiles.tsx", /resolveStorefrontCardPrice/, "Store 'Featured picks.' tiles"],
      ["src/components/store/StorePageRenderer.tsx", /resolveStorefrontCardPrice/, "Store custom product cards"],
      ["src/components/store/category/StoreCategoryCatalogGrid.tsx", /resolveStorefrontCardPrice/, "Category catalogue grid"],
      ["src/components/store/category/StoreCategoryCard.tsx", /resolveStorefrontCardPrice/, "Category cards"],
      ["src/components/store/category/StoreCategoryAccessoriesRail.tsx", /resolveStorefrontCardPrice/, "Category accessories rail"],
      ["src/components/store/mac/MacPageRenderer.tsx", /resolveStorefrontCardPrice/, "Mac pages"],
      ["src/components/store/ipad/IpadPageRenderer.tsx", /resolveStorefrontCardPrice/, "iPad pages"],
      ["src/components/store/watch/WatchPageRenderer.tsx", /resolveStorefrontCardPrice/, "Apple Watch pages"],
      ["src/components/store/airpods/AirpodsPageRenderer.tsx", /resolveStorefrontCardPrice/, "AirPods pages"],
      ["src/components/store/accessories/AccessoriesPageRenderer.tsx", /resolveStorefrontCardPrice/, "Accessories pages"],
      ["src/components/store/iphone/IphonePageRenderer.tsx", /getCardPriceDisplay/, "iPhone pages"],
      ["src/components/InstantSearch.tsx", /resolveStorefrontCardPrice/, "Search results"],
      ["src/components/MarketplaceCatalogue.tsx", /resolveStorefrontCardPrice/, "Marketplace catalogue / Others"],
      ["src/components/StoreProductCard.tsx", /getCardPriceDisplay/, "Others / catalogue product cards"],
      ["src/components/ProductCard.tsx", /getCardPriceDisplay/, "Generic product cards"],
      ["src/catalog/ukUsedMarketplace.ts", /getCardPriceDisplay|priceDisplay/, "UK Used marketplace"],
      ["src/pages/UkUsedMarketplacePage.tsx", /listing\.priceDisplay/, "UK Used marketplace cards"],
      ["src/pages/ProductDetailsPage.tsx", /pdp-price-label/, "Product detail pages"],
      ["src/components/buy/AppleDeviceConfigurator.tsx", /cfg-summary-price/, "Product configurators"],
      ["src/components/checkout/AppleCheckout.tsx", /formatGhs\(effectivePrice \* item\.quantity\)/, "Checkout / Order Review"],
      ["src/pages/admin/AdminProductManager.tsx", /formatGhs/, "Admin pricing"],
    ];
    for (const [file, pattern, label] of pricedSurfaces) {
      assert.match(await read(file), pattern, `${label} (${file}) still renders prices`);
    }

    // Cart (CartPage renders BagReview) still prices its lines.
    assert.match(await read("src/components/BagReview.tsx"), /formatGhs\(effectivePrice \* item\.quantity\)/, "Cart still displays line prices");

    console.log("Homepage-only price hiding & non-homepage price preservation tests passed!");
  } finally {
    await rm(outdir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  testHomepagePriceHiding().catch((err) => {
    console.error("Test failed:", err);
    process.exit(1);
  });
}
