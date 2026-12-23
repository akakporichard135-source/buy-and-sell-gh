import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Verifies Buy & Sell GH Out-of-Stock UI status consistency and variant-level
 * availability guards across:
 * - src/catalog/productAvailabilityStatus.ts
 * - src/components/buy/GenericBuyExperience.tsx & BuyPrimitives.tsx
 * - src/components/buy/AppleDeviceConfigurator.tsx
 * - src/pages/ProductDetailsPage.tsx
 * - src/components/ProductCard.tsx & StoreProductCard.tsx
 * - src/components/store/StoreLatestCarousel.tsx & StoreEditorialAndProductTiles.tsx
 * - src/components/store/iphone/IphonePageRenderer.tsx & IphoneCompareModal.tsx
 */
export async function testIphoneOutOfStockUi({ projectRoot, bundle, outdir }) {
  const availability = await bundle(
    path.join(projectRoot, "src/catalog/productAvailabilityStatus.ts"),
    path.join(outdir, "productAvailabilityStatus.mjs")
  );
  const pricing = await bundle(
    path.join(projectRoot, "src/utils/productPricing.ts"),
    path.join(outdir, "productPricingOos.mjs")
  );
  const simCompat = await bundle(
    path.join(projectRoot, "src/catalog/iphoneSimCompatibility.ts"),
    path.join(outdir, "iphoneSimCompatOos.mjs")
  );

  const baseImage = [{ src: "/products/buy/iphone-18-pro-colors-white.png", alt: "iPhone" }];

  // 1. Six verified in-stock Brand New iPhone configurations keep exact prices & SIM options
  const iphone18ProMax = {
    id: "iphone-18-pro-max",
    slug: "iphone-18-pro-max",
    name: "iPhone 18 Pro Max",
    brand: "Apple",
    category: "iPhones",
    model: "iPhone 18 Pro Max",
    condition: "Brand New",
    price: 19400,
    priceOnRequest: false,
    stockQuantity: 10,
    stockStatus: "In Stock",
    available: true,
    archived: false,
    storage: ["512GB"],
    colors: ["Deep Burgundy", "Space Black", "Natural Titanium", "Light Blue"],
    images: baseImage,
    tags: ["inventory:brand-new", "purchase-action:buy"],
    variants: [
      {
        id: "c54d3c92-3bf4-434b-b45d-b9bd9ace7243",
        productId: "iphone-18-pro-max",
        title: "iPhone 18 Pro Max 512GB Nano-SIM + eSIM",
        storage: "512GB",
        condition: "Brand New",
        simConfiguration: "nano-sim-esim",
        price: 22000,
        stockQuantity: 5,
        stockStatus: "In Stock",
        available: true,
        position: 1,
      },
      {
        id: "c7f4469b-89f0-48d4-a9ce-b90e9e7b7d05",
        productId: "iphone-18-pro-max",
        title: "iPhone 18 Pro Max 512GB eSIM Only",
        storage: "512GB",
        condition: "Brand New",
        simConfiguration: "esim-only",
        price: 19400,
        stockQuantity: 5,
        stockStatus: "In Stock",
        available: true,
        position: 2,
      },
      {
        id: "18pm-256",
        productId: "iphone-18-pro-max",
        title: "iPhone 18 Pro Max 256GB",
        storage: "256GB",
        condition: "Brand New",
        price: 0,
        stockQuantity: 0,
        stockStatus: "Out of Stock",
        available: false,
        position: 3,
      },
    ],
  };

  const iphone17ProMax = {
    id: "iphone-17-pro-max",
    slug: "iphone-17-pro-max",
    name: "iPhone 17 Pro Max",
    brand: "Apple",
    category: "iPhones",
    model: "iPhone 17 Pro Max",
    condition: "Brand New",
    price: 16400,
    priceOnRequest: false,
    stockQuantity: 15,
    stockStatus: "In Stock",
    available: true,
    archived: false,
    storage: ["512GB"],
    colors: ["Silver", "Cosmic Orange", "Deep Blue"],
    images: baseImage,
    tags: ["inventory:brand-new", "purchase-action:buy"],
    variants: [
      {
        id: "iphone-17-pro-max-512gb-brand-new",
        productId: "iphone-17-pro-max",
        title: "iPhone 17 Pro Max 512GB Nano-SIM + eSIM",
        storage: "512GB",
        condition: "Brand New",
        simConfiguration: "nano-sim-esim",
        price: 18000,
        stockQuantity: 10,
        stockStatus: "In Stock",
        available: true,
        position: 1,
      },
      {
        id: "iphone-17-pro-max-512gb-esim-brand-new",
        productId: "iphone-17-pro-max",
        title: "iPhone 17 Pro Max 512GB eSIM Only",
        storage: "512GB",
        condition: "Brand New",
        simConfiguration: "esim-only",
        price: 16400,
        stockQuantity: 5,
        stockStatus: "In Stock",
        available: true,
        position: 2,
      },
    ],
  };

  const iphoneDuo = {
    id: "iphone-duo",
    slug: "iphone-duo",
    name: "iPhone Duo",
    brand: "Apple",
    category: "iPhones",
    model: "iPhone Duo",
    condition: "Brand New",
    price: 28700,
    priceOnRequest: false,
    stockQuantity: 15,
    stockStatus: "In Stock",
    available: true,
    archived: false,
    storage: ["256GB", "512GB"],
    colors: ["Space Black", "Pure White"],
    images: baseImage,
    tags: ["inventory:brand-new", "purchase-action:buy"],
    variants: [
      {
        id: "873138b5-a172-493f-856f-e15303dc31ba",
        productId: "iphone-duo",
        title: "iPhone Duo 256GB eSIM Only",
        storage: "256GB",
        condition: "Brand New",
        simConfiguration: "esim-only",
        price: 28700,
        stockQuantity: 5,
        stockStatus: "In Stock",
        available: true,
        position: 1,
      },
      {
        id: "5b1d96c3-c81b-4ff1-a1ba-8b0c08bab996",
        productId: "iphone-duo",
        title: "iPhone Duo 512GB eSIM Only",
        storage: "512GB",
        condition: "Brand New",
        simConfiguration: "esim-only",
        price: 31700,
        stockQuantity: 10,
        stockStatus: "In Stock",
        available: true,
        position: 2,
      },
    ],
  };

  const expectedSix = [
    [iphone18ProMax, { storage: "512GB", simConfiguration: "nano-sim-esim" }, 22000, "GH₵ 22,000"],
    [iphone18ProMax, { storage: "512GB", simConfiguration: "esim-only" }, 19400, "GH₵ 19,400"],
    [iphone17ProMax, { storage: "512GB", simConfiguration: "nano-sim-esim" }, 18000, "GH₵ 18,000"],
    [iphone17ProMax, { storage: "512GB", simConfiguration: "esim-only" }, 16400, "GH₵ 16,400"],
    [iphoneDuo, { storage: "512GB", simConfiguration: "esim-only" }, 31700, "GH₵ 31,700"],
    [iphoneDuo, { storage: "256GB", simConfiguration: "esim-only" }, 28700, "GH₵ 28,700"],
  ];

  for (const [product, selection, expectedPrice, expectedFormatted] of expectedSix) {
    const resolved = pricing.resolveConfiguredPrice(product, selection);
    const status = availability.resolveProductAvailabilityDisplay(product, resolved);
    assert.equal(resolved.purchasable, true, `${product.slug} ${selection.storage} ${selection.simConfiguration} is purchasable`);
    assert.equal(resolved.price, expectedPrice, `${product.slug} ${selection.storage} ${selection.simConfiguration} matches exact GH₵ price`);
    assert.equal(status.canPurchase, true);
    assert.equal(status.isOutOfStock, false);
    assert.equal(status.statusBadgeLabel, "In Stock");
    assert.equal(status.priceDisplayLabel, expectedFormatted);
  }

  // 2. iPhone Duo strictly enforces eSIM only (rejects Physical SIM)
  const duoProfile = simCompat.getIphoneSimCompatibility(iphoneDuo);
  assert.equal(duoProfile.compatibilityMode, "esim-only-worldwide");
  assert.equal(duoProfile.supportsPhysicalSimTray, false);
  const duoPhysicalAttempt = pricing.resolveConfiguredPrice(iphoneDuo, {
    storage: "512GB",
    simConfiguration: "nano-sim-esim",
  });
  const duoPhysicalStatus = availability.resolveProductAvailabilityDisplay(iphoneDuo, duoPhysicalAttempt);
  assert.equal(duoPhysicalAttempt.purchasable, false, "iPhone Duo Physical SIM is rejected");
  assert.equal(duoPhysicalStatus.canPurchase, false);
  assert.equal(duoPhysicalStatus.isOutOfStock, true);
  assert.equal(duoPhysicalStatus.statusBadgeLabel, "Out of Stock");
  assert.equal(duoPhysicalStatus.priceDisplayLabel, "Contact for Price");

  // 3. Variant-level availability overrides parent availability (256GB OOS on in-stock iPhone 18 Pro Max)
  const oosVariantOnInStockParent = pricing.resolveConfiguredPrice(iphone18ProMax, {
    storage: "256GB",
    variantId: "18pm-256",
  });
  const oosVariantStatus = availability.resolveProductAvailabilityDisplay(iphone18ProMax, oosVariantOnInStockParent);
  assert.equal(oosVariantStatus.canPurchase, false, "Unavailable variant on in-stock parent cannot be purchased");
  assert.equal(oosVariantStatus.isOutOfStock, true);
  assert.equal(oosVariantStatus.statusBadgeLabel, "Out of Stock");
  assert.equal(oosVariantStatus.stockDetailLabel, "Out of Stock");
  assert.equal(oosVariantStatus.priceDisplayLabel, "Contact for Price");

  // 4. Every out-of-stock Brand New iPhone resolves as Out of Stock + Contact for Price (never Availability To Confirm or active price)
  for (const slug of [
    "iphone-18-pro",
    "iphone-17-pro",
    "iphone-17",
    "iphone-air",
    "iphone-16-pro-max",
    "iphone-16-pro",
    "iphone-16-plus",
    "iphone-16",
    "iphone-16e",
  ]) {
    const oosProduct = {
      id: slug,
      slug,
      name: slug.replace(/-/g, " "),
      brand: "Apple",
      category: "iPhones",
      model: slug,
      condition: "Brand New",
      price: 0,
      priceOnRequest: true,
      stockQuantity: 0,
      stockStatus: "Out of Stock",
      available: true,
      archived: false,
      storage: ["256GB", "512GB"],
      colors: ["Black"],
      images: baseImage,
      tags: ["inventory:brand-new", "purchase-action:enquire"],
      variants: [],
    };
    const resolved = pricing.resolveConfiguredPrice(oosProduct, { storage: "256GB", color: "Black" });
    const status = availability.resolveProductAvailabilityDisplay(oosProduct, resolved);
    assert.equal(status.canPurchase, false, `${slug} cannot be purchased`);
    assert.equal(status.isOutOfStock, true, `${slug} is marked Out of Stock`);
    assert.equal(status.statusBadgeLabel, "Out of Stock", `${slug} badge displays Out of Stock`);
    assert.equal(status.stockDetailLabel, "Out of Stock", `${slug} stock detail displays Out of Stock`);
    assert.equal(status.priceDisplayLabel, "Contact for Price", `${slug} displays Contact for Price with zero active price`);
  }

  // 5. Source-level UI wiring verification across all storefront surfaces
  const [
    genericBuySrc,
    buyPrimitivesSrc,
    pdpSrc,
    cfgSrc,
    productCardSrc,
    storeProductCardSrc,
    storeLatestSrc,
    storeTilesSrc,
    iphonePageSrc,
    iphoneCompareSrc,
  ] = await Promise.all([
    readFile(path.join(projectRoot, "src/components/buy/GenericBuyExperience.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/buy/BuyPrimitives.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/pages/ProductDetailsPage.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/buy/AppleDeviceConfigurator.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/ProductCard.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/StoreProductCard.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/store/StoreLatestCarousel.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/store/StoreEditorialAndProductTiles.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/store/iphone/IphonePageRenderer.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/store/iphone/IphoneCompareModal.tsx"), "utf8"),
  ]);

  assert.match(genericBuySrc, /resolveProductAvailabilityDisplay/, "GenericBuyExperience uses shared availability display resolver");
  assert.match(genericBuySrc, /data-testid="buy-out-of-stock-banner"/, "GenericBuyExperience renders Out of Stock banner");
  assert.match(genericBuySrc, /primaryActionDisabled=\{!purchasable\}/, "GenericBuyExperience disables primary purchase button when unavailable");
  assert.match(buyPrimitivesSrc, /data-testid="buy-header-stock-badge"/, "BuyLayout renders Out of Stock header badge");
  assert.match(buyPrimitivesSrc, /disabled=\{primaryActionDisabled\}/, "BuySummaryCard honors disabled state on unavailable products");
  assert.match(pdpSrc, /resolveProductAvailabilityDisplay/, "ProductDetailsPage uses shared availability display resolver");
  assert.match(pdpSrc, /data-testid="pdp-out-of-stock-badge"/, "ProductDetailsPage renders visible Out of Stock badge");
  assert.match(pdpSrc, /data-testid="pdp-stock-status"/, "ProductDetailsPage displays variant-derived stock status");
  assert.doesNotMatch(cfgSrc, /Combination Unavailable/, "AppleDeviceConfigurator no longer masks Out of Stock behind Combination Unavailable");
  assert.match(cfgSrc, /Contact for Price/, "AppleDeviceConfigurator displays Contact for Price for unavailable models");
  assert.match(productCardSrc, /Out of Stock/, "ProductCard displays explicit Out of Stock status");
  assert.match(storeProductCardSrc, /OUT OF STOCK/, "StoreProductCard displays OUT OF STOCK badge instead of AVAILABLE ON REQUEST");
  assert.match(storeLatestSrc, /data-testid="store-latest-oos-badge"/, "Store 'The latest.' cards render Out of Stock badge for unavailable products");
  assert.match(storeTilesSrc, /data-testid=\{isProductOutOfStock \? "store-tile-oos-badge" : undefined\}/, "Store 'Featured picks.' tiles display Out of Stock status");
  assert.match(iphonePageSrc, /Out of Stock · Contact for Price/, "IphonePageRenderer never falls back to stale GH₵ prices for out-of-stock models");
  assert.match(iphoneCompareSrc, /Out of Stock · Contact for Price/, "IphoneCompareModal suppresses stale GH₵ prices for out-of-stock models");

  console.log("iPhone Out-of-Stock UI & variant availability tests passed.");
}
