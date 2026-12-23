import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Comprehensive regression suite covering:
 * - Phase 1: Admin image lane isolation (Brand New vs UK Used) & legacy assignment cleanup
 * - Phase 2: Admin device creation across all 7 categories & preview workflow
 * - Phase 3: Colour-synced galleries (MacBook Neo Silver/Pink/Lime/Indigo, iPhone, iPad, Watch, Other) & strict missing-colour isolation
 * - Phase 4: iPhone Physical SIM vs eSIM selection & storage-specific pricing with zero fallback pricing
 * - Phase 5: Variant, Cart, Checkout & Admin Order Details snapshot integrity
 */
export async function testAdminColourSimUpgrade({ projectRoot, bundle, outdir }) {
  console.log("Running Admin, Colour Gallery & iPhone SIM Configuration Upgrade tests...");

  const [
    mediaLaneMod,
    productColorsMod,
    colorGalleryMod,
    hardwareMetaMod,
    pricingMod,
    cartOpsMod,
    orderTypesMod,
    laneMod,
  ] = await Promise.all([
    bundle(path.join(projectRoot, "src/cms/mediaLane.ts"), path.join(outdir, "mediaLane.mjs")),
    bundle(path.join(projectRoot, "src/utils/productColors.ts"), path.join(outdir, "productColors.mjs")),
    bundle(path.join(projectRoot, "src/utils/productColorGallery.ts"), path.join(outdir, "productColorGallery.mjs")),
    bundle(path.join(projectRoot, "src/catalog/variantHardwareMetadata.ts"), path.join(outdir, "variantHardwareMetadata.mjs")),
    bundle(path.join(projectRoot, "src/utils/productPricing.ts"), path.join(outdir, "productPricing.mjs")),
    bundle(path.join(projectRoot, "src/context/cartOperations.ts"), path.join(outdir, "cartOpsUpgrade.mjs")),
    bundle(path.join(projectRoot, "src/types/order.ts"), path.join(outdir, "orderTypesUpgrade.mjs")),
    bundle(path.join(projectRoot, "src/catalog/variantConditionLane.ts"), path.join(outdir, "variantConditionLaneUpgrade.mjs")),
  ]);

  // =========================================================================
  // 1. PHASE 1: ADMIN MEDIA LANE ISOLATION & STALE UK USED CLEANUP
  // =========================================================================
  const mixedMedia = [
    {
      id: "m-bn-1",
      title: "MacBook Neo Indigo Studio",
      filename: "macbook-neo-indigo.webp",
      url: "https://cdn.example.com/storage/v1/object/public/product-images/media/product/1-macbook-neo-indigo.webp",
      storagePath: "media/product/1-macbook-neo-indigo.webp",
      category: "product",
      alt: "MacBook Neo Indigo",
    },
    {
      id: "m-uk-1",
      title: "Inspected UK Used iPhone 15 Pro",
      filename: "iphone-15-pro-unit.jpg",
      url: "https://cdn.example.com/storage/v1/object/public/product-images/uk-used/iphone-15-pro/1-unit.jpg",
      storagePath: "uk-used/iphone-15-pro/1-unit.jpg",
      category: "product",
      alt: "UK Used iPhone 15 Pro",
    },
    {
      id: "m-uk-legacy",
      title: "Old UK Used iPhone 13 Photo",
      filename: "uk-used-iphone-13-old.jpg",
      url: "https://cdn.example.com/storage/v1/object/public/product-images/media/product/uk-used-iphone-13-old.jpg",
      storagePath: "media/product/uk-used-iphone-13-old.jpg",
      category: "product",
      alt: "Legacy UK Used photo",
    },
  ];

  assert.equal(mediaLaneMod.getMediaItemConditionLane(mixedMedia[0]), "brand-new");
  assert.equal(mediaLaneMod.getMediaItemConditionLane(mixedMedia[1]), "uk-used");
  assert.equal(mediaLaneMod.getMediaItemConditionLane(mixedMedia[2]), "uk-used");

  const brandNewOnly = mediaLaneMod.filterMediaItemsByLane(mixedMedia, "brand-new");
  assert.deepEqual(
    brandNewOnly.map((m) => m.id),
    ["m-bn-1"],
    "Brand New picker strictly excludes both verified uk-used/ and legacy UK Used assets"
  );

  const ukUsedOnly = mediaLaneMod.filterMediaItemsByLane(mixedMedia, "uk-used");
  assert.deepEqual(
    ukUsedOnly.map((m) => m.id),
    ["m-uk-1"],
    "UK Used picker strictly shows verified uk-used/ assets and never leaks Brand New or legacy unclassified images"
  );

  const overrideCounts = mediaLaneMod.countUkUsedOverrideAssignments({
    "iphone-14-pro": {
      productIdOrSlug: "iphone-14-pro",
      customImages: [{ src: "https://cdn.example.com/old.jpg", alt: "Old" }],
      visible: true,
      gradeNote: "Grade A",
    },
  });
  assert.deepEqual(overrideCounts, { overrideCount: 1, imageCount: 1 });
  const clearedOverrides = mediaLaneMod.clearAllUkUsedOverrideImageAssignments({
    "iphone-14-pro": {
      productIdOrSlug: "iphone-14-pro",
      customImages: [{ src: "https://cdn.example.com/old.jpg", alt: "Old" }],
      visible: true,
      gradeNote: "Grade A",
    },
  });
  assert.equal(clearedOverrides["iphone-14-pro"].customImages.length, 0, "Legacy UK Used override assignments clear cleanly");
  assert.equal(clearedOverrides["iphone-14-pro"].gradeNote, "Grade A", "Non-image override metadata stays intact");

  const [mediaLibrarySrc, productManagerSrc, buyGallerySrc, shopEditorSrc, cmsRepoSrc] = await Promise.all([
    readFile(path.join(projectRoot, "src/pages/admin/AdminMediaLibrary.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/pages/admin/AdminProductManager.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/admin/AdminBuyPageGallery.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/admin/AdminShopExperienceEditor.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/cms/supabaseCmsRepository.ts"), "utf8"),
  ]);

  assert.match(mediaLibrarySrc, /conditionLane\?: MediaLibraryLaneFilter/, "AdminMediaLibrary supports strict conditionLane filtering");
  assert.match(mediaLibrarySrc, /filterMediaItemsByLane/, "AdminMediaLibrary filters items strictly by lane");
  assert.match(mediaLibrarySrc, /admin-media-lane-switcher/, "Standalone Media Library exposes explicit Brand New / UK Used lane tabs");
  assert.match(productManagerSrc, /<AdminMediaLibrary[\s\S]*?conditionLane=\{imageAssignmentLane\}/, "AdminProductManager passes active conditionLane to Media Picker");
  assert.match(buyGallerySrc, /<AdminMediaLibrary[\s\S]*?conditionLane=\{activeLane\}/, "AdminBuyPageGallery passes activeLane to Media Picker");
  assert.match(cmsRepoSrc, /uk-used\/media\/\$\{Date\.now\(\)\}/, "UK Used media picker uploads go into isolated uk-used/media/ prefix");
  assert.match(shopEditorSrc, /clear-all-uk-used-override-images-btn/, "AdminShopExperienceEditor provides one-click stale UK Used assignment cleanup");

  // =========================================================================
  // 2. PHASE 2: ADMIN DEVICE CREATION & LIVE PREVIEW ACROSS ALL CATEGORIES
  // =========================================================================
  assert.match(productManagerSrc, /admin-new-product-variant-guide/, "AdminProductManager guides new product creation directly to variant & photo unlock");
  assert.match(productManagerSrc, /admin-preview-product-btn/, "AdminProductManager includes live product & colour preview button");
  assert.match(productManagerSrc, /admin-product-preview-modal/, "AdminProductManager renders interactive product & colour-switching preview modal");
  assert.match(productManagerSrc, /product-image-color-assignment/, "AdminProductManager allows assigning uploaded photos directly to exact colours");
  assert.match(productManagerSrc, /AdminIphoneSimPricingMatrix/, "AdminProductManager embeds the iPhone Storage x SIM Pricing Matrix");

  // =========================================================================
  // 3. PHASE 3: COLOUR SWITCHING & STRICT IMAGE ISOLATION
  // =========================================================================
  // 3a. MacBook Neo reference example: Silver, Pink, Lime, Indigo (and Blush/Citrus)
  assert.equal(productColorsMod.resolveColorOption("Lime").hex, "#d7df5a", "Lime swatch resolves authentic MacBook Neo Lime hex");
  assert.equal(productColorsMod.resolveColorOption("Pink").hex, "#e8a8b8", "Pink swatch resolves authentic Pink hex");
  assert.equal(productColorsMod.resolveColorOption("Indigo").hex, "#4b5a7d", "Indigo swatch resolves authentic Indigo hex");
  assert.equal(productColorsMod.resolveColorOption("Silver").hex, "#e3e4e5", "Silver swatch resolves authentic Silver hex");

  const macBookNeoProduct = {
    id: "prod-macbook-neo",
    slug: "macbook-neo",
    name: "MacBook Neo",
    brand: "Apple",
    model: "MacBook Neo",
    category: "MacBooks",
    mainWebsiteSection: "Mac",
    condition: "Brand New",
    conditionLane: "brand-new",
    price: 14500,
    stockQuantity: 10,
    stockStatus: "In Stock",
    storage: ["256GB", "512GB"],
    colors: ["Silver", "Pink", "Lime", "Indigo"],
    defaultColor: "Silver",
    images: [],
    available: true,
    specs: [],
    box: [],
    description: "MacBook Neo",
    imageTone: "light",
  };

  const neoPrimaryImages = new Set();
  for (const finish of ["Silver", "Pink", "Lime", "Indigo"]) {
    const resolved = colorGalleryMod.resolveColorGallery({
      product: macBookNeoProduct,
      slug: "macbook-neo",
      selectedColor: finish,
      requireManagedImages: true,
      strictColorIsolation: true,
    });
    assert.equal(resolved.hasDedicatedColorImages, true, `MacBook Neo ${finish} resolves dedicated colour photos`);
    assert.ok(resolved.images.length >= 3, `MacBook Neo ${finish} has full multi-angle gallery (${resolved.images.length})`);
    assert.ok(resolved.mainImage?.src, `MacBook Neo ${finish} has main image`);
    neoPrimaryImages.add(resolved.mainImage.src);
  }
  assert.equal(
    neoPrimaryImages.size,
    4,
    "All 4 MacBook Neo finishes (Silver, Pink, Lime, Indigo) display 4 distinct main images"
  );

  // 3b. Admin-tagged ProductImage.colorFinish switching (Brand New & UK Used)
  const adminTaggedUkUsedPhone = {
    id: "prod-uk-15-pro",
    slug: "iphone-15-pro-uk-used",
    name: "iPhone 15 Pro",
    brand: "Apple",
    model: "iPhone 15 Pro",
    category: "iPhones",
    condition: "UK Used",
    conditionLane: "uk-used",
    price: 9800,
    stockQuantity: 2,
    stockStatus: "In Stock",
    storage: ["256GB"],
    colors: ["Black Titanium", "Natural Titanium", "Blue Titanium"],
    defaultColor: "Black Titanium",
    images: [
      {
        id: "img-uk-black-1",
        src: "https://cdn.example.com/uk-used/iphone-15-pro/black-front.jpg",
        alt: "Inspected iPhone 15 Pro unit front",
        conditionLane: "uk-used",
        colorFinish: "Black Titanium",
        variantIds: ["v-uk-black"],
      },
      {
        id: "img-uk-black-2",
        src: "https://cdn.example.com/uk-used/iphone-15-pro/black-back.jpg",
        alt: "Inspected iPhone 15 Pro unit back",
        conditionLane: "uk-used",
        colorFinish: "Black Titanium",
        variantIds: ["v-uk-black"],
      },
      {
        id: "img-uk-nat-1",
        src: "https://cdn.example.com/uk-used/iphone-15-pro/natural-front.jpg",
        alt: "Inspected iPhone 15 Pro unit front",
        conditionLane: "uk-used",
        colorFinish: "Natural Titanium",
        variantIds: ["v-uk-nat"],
      },
    ],
    variants: [
      {
        id: "v-uk-black",
        productId: "prod-uk-15-pro",
        title: "iPhone 15 Pro 256GB Black Titanium",
        storage: "256GB",
        finish: "Black Titanium",
        condition: "UK Used",
        price: 9800,
        stockQuantity: 1,
        stockStatus: "In Stock",
        available: true,
        position: 1,
      },
      {
        id: "v-uk-nat",
        productId: "prod-uk-15-pro",
        title: "iPhone 15 Pro 256GB Natural Titanium",
        storage: "256GB",
        finish: "Natural Titanium",
        condition: "UK Used",
        price: 9900,
        stockQuantity: 1,
        stockStatus: "In Stock",
        available: true,
        position: 2,
      },
    ],
    available: true,
    specs: [],
    box: [],
    description: "UK Used iPhone 15 Pro",
    imageTone: "light",
  };

  const ukBlackGal = colorGalleryMod.resolveColorGallery({
    product: adminTaggedUkUsedPhone,
    selectedColor: "Black Titanium",
    strictColorIsolation: true,
  });
  assert.equal(ukBlackGal.hasDedicatedColorImages, true);
  assert.equal(ukBlackGal.images.length, 2, "UK Used Black Titanium returns its 2 dedicated photos");
  assert.ok(ukBlackGal.images.every((i) => i.src.includes("black-")), "No Natural Titanium photo leaks into Black Titanium");

  const ukNatGal = colorGalleryMod.resolveColorGallery({
    product: adminTaggedUkUsedPhone,
    selectedColor: "Natural Titanium",
    strictColorIsolation: true,
  });
  assert.equal(ukNatGal.hasDedicatedColorImages, true);
  assert.equal(ukNatGal.images.length, 1);
  assert.ok(ukNatGal.mainImage.src.includes("natural-front.jpg"), "Switching to Natural Titanium loads Natural Titanium photo");

  // 3c. Missing colour image MUST NOT substitute another colour's image!
  const ukMissingBlueGal = colorGalleryMod.resolveColorGallery({
    product: adminTaggedUkUsedPhone,
    selectedColor: "Blue Titanium",
    strictColorIsolation: true,
  });
  assert.equal(ukMissingBlueGal.images.length, 0, "Missing colour returns empty gallery instead of another colour's image");
  assert.equal(ukMissingBlueGal.source, "empty");
  assert.equal(ukMissingBlueGal.hasDedicatedColorImages, false);

  const [gallerySrc, configuratorSrc, pdpSrc] = await Promise.all([
    readFile(path.join(projectRoot, "src/components/buy/SwipeableProductGallery.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/buy/AppleDeviceConfigurator.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/pages/ProductDetailsPage.tsx"), "utf8"),
  ]);
  assert.match(gallerySrc, /gallery-image-unavailable/, "SwipeableProductGallery renders explicit clean image-unavailable state");
  assert.match(configuratorSrc, /hydratedSelectionKeyRef/, "AppleDeviceConfigurator preserves active user colour/storage/SIM across re-renders");
  assert.match(configuratorSrc, /strictColorIsolation: hasMultipleColorOptions/, "AppleDeviceConfigurator enforces strict multi-colour image isolation");
  assert.match(pdpSrc, /strictColorIsolation: hasMultipleColorOptions/, "ProductDetailsPage enforces strict multi-colour image isolation");

  // =========================================================================
  // 4. PHASE 4: IPHONE SIM & STORAGE-SPECIFIC PRICING (OFFICIAL APPLE SPECS)
  // =========================================================================
  assert.equal(hardwareMetaMod.formatSimConfigurationLabel("nano-sim-esim"), "Nano-SIM + eSIM");
  assert.equal(hardwareMetaMod.formatSimConfigurationLabel("dual-physical-sim"), "Dual Nano-SIM (Two Physical SIMs)");
  assert.equal(hardwareMetaMod.formatSimConfigurationLabel("esim-only"), "eSIM Only");
  assert.equal(
    hardwareMetaMod.formatSimConfigurationLabel("other-verified", "HK Dual Physical"),
    "HK Dual Physical"
  );
  assert.equal(hardwareMetaMod.formatRegionOfSaleLabel("GB"), "United Kingdom (GB)");
  assert.equal(hardwareMetaMod.formatRegionOfSaleLabel("AE"), "United Arab Emirates (AE)");

  // Synthetic test-fixture iPhone with verified storage-specific Physical SIM vs eSIM prices
  const testFixtureIphone = {
    id: "test-iphone-17-pro-sim",
    slug: "iphone-17-pro",
    name: "iPhone 17 Pro",
    brand: "Apple",
    model: "iPhone 17 Pro",
    category: "iPhones",
    mainWebsiteSection: "iPhone",
    condition: "Brand New",
    conditionLane: "brand-new",
    price: 18200,
    stockQuantity: 12,
    stockStatus: "In Stock",
    storage: ["256GB", "512GB", "1TB"],
    colors: ["Silver", "Cosmic Orange", "Deep Blue"],
    defaultColor: "Silver",
    images: [],
    available: true,
    specs: [],
    box: [],
    description: "Test fixture iPhone 17 Pro",
    imageTone: "light",
    variants: [
      {
        id: "v-256-psim",
        productId: "test-iphone-17-pro-sim",
        title: "iPhone 17 Pro 256GB Nano-SIM + eSIM A3523 (GB)",
        storage: "256GB",
        condition: "Brand New",
        simConfiguration: "nano-sim-esim",
        regionOfSale: "GB",
        appleModelIdentifier: "A3523",
        price: 19500,
        stockQuantity: 4,
        stockStatus: "In Stock",
        available: true,
        position: 1,
      },
      {
        id: "v-256-esim",
        productId: "test-iphone-17-pro-sim",
        title: "iPhone 17 Pro 256GB eSIM Only A3256 (US)",
        storage: "256GB",
        condition: "Brand New",
        simConfiguration: "esim-only",
        regionOfSale: "US",
        appleModelIdentifier: "A3256",
        price: 18200,
        stockQuantity: 5,
        stockStatus: "In Stock",
        available: true,
        position: 2,
      },
      {
        id: "v-512-psim",
        productId: "test-iphone-17-pro-sim",
        title: "iPhone 17 Pro 512GB Nano-SIM + eSIM A3523 (GB)",
        storage: "512GB",
        condition: "Brand New",
        simConfiguration: "nano-sim-esim",
        regionOfSale: "GB",
        appleModelIdentifier: "A3523",
        price: 22500,
        stockQuantity: 2,
        stockStatus: "In Stock",
        available: true,
        position: 3,
      },
      {
        id: "v-512-esim",
        productId: "test-iphone-17-pro-sim",
        title: "iPhone 17 Pro 512GB eSIM Only A3256 (US)",
        storage: "512GB",
        condition: "Brand New",
        simConfiguration: "esim-only",
        regionOfSale: "US",
        appleModelIdentifier: "A3256",
        price: 21000,
        stockQuantity: 3,
        stockStatus: "In Stock",
        available: true,
        position: 4,
      },
      {
        id: "v-1tb-psim",
        productId: "test-iphone-17-pro-sim",
        title: "iPhone 17 Pro 1TB Nano-SIM + eSIM A3523 (GB)",
        storage: "1TB",
        condition: "Brand New",
        simConfiguration: "nano-sim-esim",
        regionOfSale: "GB",
        appleModelIdentifier: "A3523",
        price: 25800,
        stockQuantity: 1,
        stockStatus: "Low Stock",
        available: true,
        position: 5,
      },
      // Intentionally NO 1TB eSIM Only variant!
    ],
  };

  const p256Psim = pricingMod.resolveConfiguredPrice(testFixtureIphone, {
    storage: "256GB",
    color: "Silver",
    simConfiguration: "nano-sim-esim",
    conditionLane: "brand-new",
  });
  assert.equal(p256Psim.purchasable, true);
  assert.equal(p256Psim.price, 19500);
  assert.equal(p256Psim.variant.id, "v-256-psim");

  // Crucial regression: storage-tiered Brand New products whose variants do not specify per-variant finish
  // MUST retain product.colors & defaultColor inside buildConditionLaneProduct so colour swatches render!
  const iphoneLaneView = laneMod.buildConditionLaneProduct(testFixtureIphone, "brand-new");
  assert.ok(iphoneLaneView, "Brand New lane view exists for storage-tiered iPhone");
  assert.deepEqual(
    iphoneLaneView.colors,
    ["Silver", "Cosmic Orange", "Deep Blue"],
    "buildConditionLaneProduct preserves product.colors when variants share finishes"
  );
  assert.equal(iphoneLaneView.defaultColor, "Silver");

  // Crucial regression: selecting an explicit parent colour (Cosmic Orange) together with a shared-finish
  // storage+SIM variantId under conditionLane="brand-new" MUST stay purchasable and preserve exact SIM pricing!
  const p256PsimExplicitVariant = pricingMod.resolveConfiguredPrice(iphoneLaneView, {
    storage: "256GB",
    color: "Cosmic Orange",
    finish: "Cosmic Orange",
    simConfiguration: "nano-sim-esim",
    regionOfSale: "GB",
    appleModelIdentifier: "A3523",
    variantId: "v-256-psim",
    conditionLane: "brand-new",
  });
  assert.equal(p256PsimExplicitVariant.purchasable, true, "Explicit variantId + parent colour Cosmic Orange resolves purchasable");
  assert.equal(p256PsimExplicitVariant.price, 19500);
  assert.equal(p256PsimExplicitVariant.variant.id, "v-256-psim");

  // And an unlisted/bogus colour MUST still be rejected!
  const p256BogusColor = pricingMod.resolveConfiguredPrice(iphoneLaneView, {
    storage: "256GB",
    color: "Neon Green",
    finish: "Neon Green",
    simConfiguration: "nano-sim-esim",
    variantId: "v-256-psim",
    conditionLane: "brand-new",
  });
  assert.equal(p256BogusColor.purchasable, false, "Unlisted colour not in product.colors is rejected");

  const p256Esim = pricingMod.resolveConfiguredPrice(testFixtureIphone, {
    storage: "256GB",
    color: "Silver",
    simConfiguration: "esim-only",
    conditionLane: "brand-new",
  });
  assert.equal(p256Esim.purchasable, true);
  assert.equal(p256Esim.price, 18200);
  assert.equal(p256Esim.variant.id, "v-256-esim");

  const p512Psim = pricingMod.resolveConfiguredPrice(testFixtureIphone, {
    storage: "512GB",
    color: "Cosmic Orange",
    simConfiguration: "nano-sim-esim",
    conditionLane: "brand-new",
  });
  assert.equal(p512Psim.purchasable, true);
  assert.equal(p512Psim.price, 22500);
  assert.equal(p512Psim.variant.id, "v-512-psim");

  const p512Esim = pricingMod.resolveConfiguredPrice(testFixtureIphone, {
    storage: "512GB",
    color: "Deep Blue",
    simConfiguration: "esim-only",
    conditionLane: "brand-new",
  });
  assert.equal(p512Esim.purchasable, true);
  assert.equal(p512Esim.price, 21000);
  assert.equal(p512Esim.variant.id, "v-512-esim");

  // Unavailable Storage + SIM combination MUST NOT fall back to Physical SIM price!
  const p1tbEsimUnavailable = pricingMod.resolveConfiguredPrice(testFixtureIphone, {
    storage: "1TB",
    color: "Silver",
    simConfiguration: "esim-only",
    conditionLane: "brand-new",
  });
  assert.equal(p1tbEsimUnavailable.purchasable, false, "Unconfigured 1TB eSIM is rejected");
  assert.equal(p1tbEsimUnavailable.price, 0, "Unavailable SIM combo has zero fallback pricing");
  assert.equal(p1tbEsimUnavailable.effectiveStock, 0, "Unavailable SIM combo has zero effective stock");

  // =========================================================================
  // 5. PHASE 5: VARIANT, CART, CHECKOUT & ADMIN ORDER DETAILS INTEGRITY
  // =========================================================================
  const cartPsimItem = {
    product: testFixtureIphone,
    storage: "256GB",
    color: "Silver",
    quantity: 1,
    conditionLane: "brand-new",
    selectedCondition: "Brand New",
    variantId: "v-256-psim",
    variantTitle: "iPhone 17 Pro 256GB Physical SIM + eSIM (GB)",
    configuredPrice: 19500,
    options: {
      storage: "256GB",
      finish: "Silver",
      condition: "Brand New",
      conditionLane: "brand-new",
      simConfiguration: "nano-sim-esim",
      regionOfSale: "GB",
      appleModelIdentifier: "A3523",
    },
  };
  const cartEsimItem = {
    ...cartPsimItem,
    variantId: "v-256-esim",
    variantTitle: "iPhone 17 Pro 256GB eSIM Only A3256 (US)",
    configuredPrice: 18200,
    options: {
      ...cartPsimItem.options,
      simConfiguration: "esim-only",
      regionOfSale: "US",
      appleModelIdentifier: "A3256",
    },
  };
  assert.notEqual(
    cartOpsMod.cartItemKey(cartPsimItem),
    cartOpsMod.cartItemKey(cartEsimItem),
    "Physical SIM and eSIM variants for same model/storage/colour keep distinct cart keys"
  );

  const orderItems = orderTypesMod.cartItemsToOrderItems([cartPsimItem, cartEsimItem]);
  assert.equal(orderItems[0].variantId, "v-256-psim");
  assert.equal(orderItems[0].unitPrice, 19500);
  assert.equal(orderItems[0].specifications.simConfiguration, "nano-sim-esim");
  assert.equal(orderItems[0].specifications.regionOfSale, "GB");
  assert.equal(orderItems[0].specifications.appleModelIdentifier, "A3523");
  assert.equal(orderItems[1].variantId, "v-256-esim");
  assert.equal(orderItems[1].unitPrice, 18200);
  assert.equal(orderItems[1].specifications.simConfiguration, "esim-only");

  const configSummary = orderTypesMod.formatOrderConfigurationSummary([
    {
      productId: testFixtureIphone.id,
      productSlug: testFixtureIphone.slug,
      productName: testFixtureIphone.name,
      selectedStorage: "256GB",
      selectedColour: "Silver",
      quantity: 1,
      variantId: "v-256-psim",
      specifications: orderItems[0].specifications,
    },
  ]);
  assert.match(configSummary, /SIM configuration: Nano-SIM \+ eSIM/, "Order configuration summary formats Apple-accurate SIM label cleanly");
  assert.match(configSummary, /Region of sale: United Kingdom \(GB\)/, "Order configuration summary includes human-readable region of sale");
  assert.match(configSummary, /Apple model identifier: A3523/, "Order configuration summary includes exact Apple model ID");

  const [orderRepoSrc, adminOrderDetailSrc, bagReviewSrc, checkoutSrc] = await Promise.all([
    readFile(path.join(projectRoot, "src/orders/supabaseOrderRepository.ts"), "utf8"),
    readFile(path.join(projectRoot, "src/pages/admin/AdminOrderDetailPage.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/BagReview.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/checkout/AppleCheckout.tsx"), "utf8"),
  ]);

  assert.match(orderRepoSrc, /orderSelectWithVariantSnapshot/, "Order repository fetches Migration 033 variant_id & selected_configuration snapshots");
  assert.match(orderRepoSrc, /isMissingOrderSnapshotColumnsError/, "Order repository falls back gracefully if pre-Migration-033 schema");
  assert.match(adminOrderDetailSrc, /admin-order-item-sim/, "Admin Order Details renders SIM configuration badge");
  assert.match(adminOrderDetailSrc, /admin-order-item-region/, "Admin Order Details renders Region of Sale badge");
  assert.match(adminOrderDetailSrc, /admin-order-item-model-id/, "Admin Order Details renders Apple Model ID badge");
  assert.match(bagReviewSrc, /formatSimConfigurationLabel/, "BagReview formats SIM configuration human-readably");
  assert.match(checkoutSrc, /formatSimConfigurationShortLabel/, "AppleCheckout formats SIM configuration human-readably");

  console.log("All Admin, Colour Gallery & iPhone SIM Configuration Upgrade tests passed!");
}
