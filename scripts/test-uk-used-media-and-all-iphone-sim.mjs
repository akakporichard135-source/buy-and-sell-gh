import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Comprehensive verification suite covering:
 * - Phase 1: UK Used upload validation (magic bytes, MIME aliases, oversized/HEIC/errors),
 *            media_library registration, lane-preserving replacement, & /uk-used hydration
 * - Phase 2: UK Used browsing links & destinations (zero primary /pre-order misdirection)
 * - Phase 3: Sourcing / Pre-Order page clean redesign (zero hero image, ?device= & ?model= support)
 * - Phase 4: Admin Media Library safe deletion (live reference detection across products/galleries/
 *            drafts/pages/promotions + uk-used/ Storage path extraction + no false filename collisions)
 * - Phase 5: All-iPhone Physical SIM / eSIM hardware compatibility (iPhone 11–18, Air eSIM-only,
 *            Duo, 16e/17e, UK Used, Admin-created models) + legacy variant classification & strict matching
 */
export async function testUkUsedMediaAndAllIphoneSim({ projectRoot, bundle, outdir }) {
  console.log("Running UK Used Upload, Safe Media Delete, Sourcing Redesign & All-iPhone SIM tests...");

  const [
    uploadValMod,
    iphoneSimMod,
    ukUsedMod,
    cmsRepoMod,
    pricingMod,
    cartOpsMod,
  ] = await Promise.all([
    bundle(
      path.join(projectRoot, "src/cms/imageUploadValidation.ts"),
      path.join(outdir, "imageUploadValidation.mjs")
    ),
    bundle(
      path.join(projectRoot, "src/catalog/iphoneSimCompatibility.ts"),
      path.join(outdir, "iphoneSimCompatibility.mjs")
    ),
    bundle(
      path.join(projectRoot, "src/catalog/ukUsedMarketplace.ts"),
      path.join(outdir, "ukUsedMarketplacePhase6.mjs"),
      "browser"
    ),
    bundle(
      path.join(projectRoot, "src/cms/supabaseCmsRepository.ts"),
      path.join(outdir, "supabaseCmsRepoPhase6.mjs"),
      "browser"
    ),
    bundle(
      path.join(projectRoot, "src/utils/productPricing.ts"),
      path.join(outdir, "productPricingPhase6.mjs")
    ),
    bundle(
      path.join(projectRoot, "src/context/cartOperations.ts"),
      path.join(outdir, "cartOpsPhase6.mjs")
    ),
  ]);

  // =========================================================================
  // 1. PHASE 1: MAGIC-BYTE IMAGE VALIDATION, ERROR FORMATTING & STORAGE PATHS
  // =========================================================================
  const makeMockFile = (bytes, name, type = "", sizeOverride) => {
    const arr = new Uint8Array(bytes);
    return {
      name,
      type,
      size: sizeOverride ?? arr.byteLength,
      slice: (start, end) => ({
        arrayBuffer: async () => arr.slice(start, end).buffer,
      }),
    };
  };

  // Authentic JPEG with empty browser MIME type ("") and alias "image/jpg" must PASS
  const jpegBytes = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01];
  const pngBytes = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d];
  const webpBytes = [
    0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
  ];
  const heicBytes = [
    0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63, 0x00, 0x00, 0x00, 0x00,
  ];

  const validJpegEmptyType = await uploadValMod.validateImageUploadFile(
    makeMockFile(jpegBytes, "IMG_1022.JPG", "")
  );
  assert.equal(validJpegEmptyType.mime, "image/jpeg");
  assert.equal(validJpegEmptyType.extension, "jpg");

  const validPngAlias = await uploadValMod.validateImageUploadFile(
    makeMockFile(pngBytes, "unit.png", "image/x-png")
  );
  assert.equal(validPngAlias.mime, "image/png");
  assert.equal(validPngAlias.extension, "png");

  const validWebpOctet = await uploadValMod.validateImageUploadFile(
    makeMockFile(webpBytes, "unit.webp", "application/octet-stream")
  );
  assert.equal(validWebpOctet.mime, "image/webp");

  // Oversized file (>5MB) rejected cleanly
  await assert.rejects(
    () =>
      uploadValMod.validateImageUploadFile(
        makeMockFile(jpegBytes, "huge.jpg", "image/jpeg", 6.5 * 1024 * 1024)
      ),
    /exceeds the 5 MB upload limit/i,
    "Oversized UK Used photo must produce a clear 5MB error"
  );

  // Apple HEIC file rejected with actionable conversion message
  await assert.rejects(
    () => uploadValMod.validateImageUploadFile(makeMockFile(heicBytes, "IMG_001.heic", "image/heic")),
    /HEIC\/HEIF/i,
    "HEIC files must report a clear conversion error"
  );

  // Non-image text disguised as .jpg rejected
  await assert.rejects(
    () =>
      uploadValMod.validateImageUploadFile(
        makeMockFile([0x48, 0x65, 0x6c, 0x6c, 0x6f, 0x20, 0x77, 0x6f, 0x72, 0x6c, 0x64, 0x21], "fake.jpg", "image/jpeg")
      ),
    /not a supported JPG, PNG, WebP, or AVIF/i,
    "Corrupt/non-image file disguised as JPEG must be rejected"
  );

  // Storage error translation covers RLS, AAL2, 413, MIME, Network
  assert.match(
    uploadValMod.formatStorageUploadError({ message: "new row violates row-level security policy" }, "UK Used photo").message,
    /Permission denied.*AAL2/i
  );
  assert.match(
    uploadValMod.formatStorageUploadError({ message: "The object exceeded the maximum allowed size" }, "UK Used photo").message,
    /5 MB Supabase Storage limit/i
  );
  assert.match(
    uploadValMod.formatStorageUploadError({ message: "AAL2 MFA required" }, "UK Used photo").message,
    /Admin MFA verification/i
  );

  // Managed product-images Storage path extraction covers media/, uk-used/, and <slug>/
  assert.equal(
    uploadValMod.extractManagedProductImagesStoragePath(
      "uk-used/iphone-15/1798015264-real.jpg",
      "https://proj.supabase.co/storage/v1/object/public/product-images/uk-used/iphone-15/1798015264-real.jpg"
    ),
    "uk-used/iphone-15/1798015264-real.jpg"
  );
  assert.equal(
    uploadValMod.extractManagedProductImagesStoragePath(
      undefined,
      "https://proj.supabase.co/storage/v1/object/public/product-images/uk-used/media/1798-unit.png?v=2"
    ),
    "uk-used/media/1798-unit.png"
  );
  assert.equal(
    uploadValMod.extractManagedProductImagesStoragePath("/products/iphone-18-pro.webp", "/products/iphone-18-pro.webp"),
    null,
    "Static bundled /products/ assets must never be treated as deletable Storage objects"
  );

  // UK Used pure product (parent condition='Brand New' legacy anomaly, all variants UK Used) accepts lane-tagged image
  const legacyHybridUkUsedIphone = {
    id: "iphone-15",
    slug: "iphone-15",
    name: "iPhone 15",
    category: "iPhones",
    mainWebsiteSection: "iPhone",
    brand: "Apple",
    model: "iPhone 15",
    condition: "Brand New", // Matches real Production anomaly on 14 UK Used iPhones!
    price: 7500,
    stockQuantity: 3,
    stockStatus: "In Stock",
    available: true,
    archived: false,
    storage: ["128GB", "256GB"],
    colors: ["Black", "Blue"],
    description: "",
    images: [
      {
        id: "uk-used-real-1",
        src: "https://proj.supabase.co/storage/v1/object/public/product-images/uk-used/iphone-15/1-real.jpg",
        alt: "iPhone 15 UK Used real photo",
        conditionLane: "uk-used",
        variantIds: ["var-15-128-uk"],
      },
    ],
    variants: [
      {
        id: "var-15-128-uk",
        productId: "iphone-15",
        title: "128GB UK Used",
        storage: "128GB",
        condition: "UK Used",
        price: 7500,
        stockQuantity: 3,
        stockStatus: "In Stock",
        available: true,
        position: 0,
      },
    ],
  };

  const resolvedUkImages = ukUsedMod.resolveVerifiedUkUsedImages(legacyHybridUkUsedIphone);
  assert.equal(resolvedUkImages.length, 1, "Pure UK Used product resolves verified UK Used photo cleanly");
  const readiness = ukUsedMod.getUkUsedAdminPublishReadiness(legacyHybridUkUsedIphone);
  assert.equal(readiness.willAppearInMarketplace, true, "Published UK Used iPhone with valid photo appears in /uk-used");

  // Brand New image NEVER enters UK Used resolution
  const brandNewImageLeakAttempt = {
    ...legacyHybridUkUsedIphone,
    images: [
      {
        id: "bn-studio-1",
        src: "/products/iphone-15.webp",
        alt: "Brand New Studio",
        conditionLane: "brand-new",
      },
    ],
  };
  assert.equal(
    ukUsedMod.resolveVerifiedUkUsedImages(brandNewImageLeakAttempt).length,
    0,
    "Brand New images must never leak into UK Used gallery"
  );

  // =========================================================================
  // 2. PHASE 2 & 3: UK USED DESTINATIONS & CLEAN SOURCING PAGE REDESIGN
  // =========================================================================
  const [
    ukUsedPageSrc,
    deviceRequestSrc,
    serviceCssSrc,
    appSrc,
    headerSrc,
    navBuilderSrc,
    storefrontMgrSrc,
    shopEditorSrc,
    productMgrSrc,
    productRepoSrc,
    cmsRepoSrc,
    mediaLibrarySrc,
    buyGallerySrc,
  ] = await Promise.all([
    readFile(path.join(projectRoot, "src/pages/UkUsedMarketplacePage.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/pages/DeviceRequestPage.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/styles/service-experience.css"), "utf8"),
    readFile(path.join(projectRoot, "src/App.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/Header.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/catalog/desktopNavMenuBuilder.ts"), "utf8"),
    readFile(path.join(projectRoot, "src/pages/admin/AdminStorefrontManager.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/admin/AdminShopExperienceEditor.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/pages/admin/AdminProductManager.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/catalog/supabaseProductRepository.ts"), "utf8"),
    readFile(path.join(projectRoot, "src/cms/supabaseCmsRepository.ts"), "utf8"),
    readFile(path.join(projectRoot, "src/pages/admin/AdminMediaLibrary.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/admin/AdminBuyPageGallery.tsx"), "utf8"),
  ]);

  // Phase 1 source invariants
  assert.match(ukUsedPageSrc, /fetchAllPublishedBuyGalleries/, "/uk-used hydrates published Buy Galleries");
  assert.match(ukUsedPageSrc, /subscribeToPublishedUpdates/, "/uk-used listens for live publish updates");
  assert.match(productRepoSrc, /from\("media_library"\)\.upsert/, "uploadUkUsedProductImage registers uploads in media_library");
  assert.match(productRepoSrc, /broadcastPublishedUpdate\("media"/, "uploadUkUsedProductImage broadcasts media update so Admin Media Library refreshes immediately");
  assert.match(cmsRepoSrc, /isExistingUkUsed\s*\?\s*`uk-used\/media\//, "updateMediaAsset preserves uk-used/ prefix on replacement");
  assert.match(storefrontMgrSrc, /conditionLane:\s*options\?\.conditionLane/, "AdminStorefrontManager forwards conditionLane to Media Picker");
  assert.match(shopEditorSrc, /\{\s*conditionLane:\s*"uk-used"\s*\}/, "Shop Experience UK Used picker locks to uk-used lane");
  assert.match(productMgrSrc, /effectiveDefaultLane/, "AdminProductManager derives default image lane from actual UK Used variants");
  assert.match(buyGallerySrc, /sharedFinishMatches/, "AdminBuyPageGallery supports shared-finish (finish=NULL) variants across colour tabs");

  // Phase 2 route & CTA invariants
  assert.doesNotMatch(
    ukUsedPageSrc,
    /<Link\s+to="\/pre-order"\s+className="bsg-ukused-btn-gold"/,
    "Primary gold CTAs on /uk-used must never misdirect browsing customers to /pre-order"
  );
  assert.match(appSrc, /path="\/uk-used"\s+element=\{<UkUsedMarketplacePage \/>\}/);
  assert.match(appSrc, /path="\/uk-used-devices"\s+element=\{<Navigate to="\/uk-used" replace \/>\}/);
  assert.match(appSrc, /path="\/shop\/uk-used"\s+element=\{<Navigate to="\/uk-used" replace \/>\}/);
  assert.match(appSrc, /path="\/category\/uk-used-devices"\s+element=\{<Navigate to="\/uk-used" replace \/>\}/);
  assert.match(headerSrc, /label:\s*"Explore All UK Used",\s*to:\s*"\/uk-used"/);
  assert.match(navBuilderSrc, /label:\s*"Explore All UK Used",\s*to:\s*"\/uk-used"/);

  // Phase 3 sourcing page redesign invariants
  assert.doesNotMatch(
    deviceRequestSrc,
    /homepage-preorder-premium\.jpg|<img\b|preorder-hero/,
    "Redesigned sourcing page must remove the oversized promotional hero image completely"
  );
  assert.match(deviceRequestSrc, /serviceType="pre-order"/, "Sourcing page retains working pre-order submission");
  assert.match(deviceRequestSrc, /searchParams\.get\("device"\)/, "Sourcing page supports ?device= pre-fill as well as ?model=");
  assert.match(deviceRequestSrc, /to="\/uk-used"/, "Sourcing page provides a clear return link to /uk-used");
  assert.match(serviceCssSrc, /\.sourcing-workspace-grid/, "Sourcing page uses responsive two-column layout styles");

  // =========================================================================
  // 3. PHASE 4: ADMIN MEDIA LIBRARY SAFE DELETION & ACCURATE USAGE DETECTION
  // =========================================================================
  const usedUkMedia = {
    id: "media-uk-used-1",
    title: "iPhone 15 Real Unit",
    filename: "photo.jpg",
    url: "https://proj.supabase.co/storage/v1/object/public/product-images/uk-used/iphone-15/1-real.jpg",
    storagePath: "uk-used/iphone-15/1-real.jpg",
    mimeType: "image/jpeg",
    category: "product",
    alt: "iPhone 15 UK Used",
    createdAt: "2026-12-23T00:00:00Z",
    updatedAt: "2026-12-23T00:00:00Z",
  };
  const unusedUkMediaSameFilename = {
    id: "media-uk-unused-2",
    title: "Unused Draft Photo",
    filename: "photo.jpg", // Same generic filename must NOT trigger false collision!
    url: "https://proj.supabase.co/storage/v1/object/public/product-images/uk-used/iphone-14/999-unused.jpg",
    storagePath: "uk-used/iphone-14/999-unused.jpg",
    mimeType: "image/jpeg",
    category: "product",
    alt: "Unused photo",
    createdAt: "2026-12-23T00:00:00Z",
    updatedAt: "2026-12-23T00:00:00Z",
  };

  const usagesForReferenced = cmsRepoMod.getMediaAssetUsages(
    usedUkMedia,
    null,
    null,
    null,
    {
      products: [legacyHybridUkUsedIphone],
      promotions: [
        {
          id: "promo-1",
          title: "Accra Weekend Deal",
          banner_image: usedUkMedia.url,
        },
      ],
    }
  );
  assert.ok(
    usagesForReferenced.some((u) => u.type === "product" && u.location.includes("iPhone 15")),
    "Referenced media must detect live Product/Variant gallery usage"
  );
  assert.ok(
    usagesForReferenced.some((u) => u.type === "promotion" && u.location.includes("Accra Weekend Deal")),
    "Referenced media must detect Promotion campaign usage"
  );

  const usagesForUnused = cmsRepoMod.getMediaAssetUsages(
    unusedUkMediaSameFilename,
    null,
    null,
    null,
    { products: [legacyHybridUkUsedIphone] }
  );
  assert.equal(
    usagesForUnused.length,
    0,
    "Unused media sharing a generic filename like photo.jpg must NOT falsely collide with another asset"
  );

  assert.match(cmsRepoSrc, /fetchLiveMediaAssetUsages/, "Permanent delete runs authoritative live reference scan");
  assert.match(cmsRepoSrc, /extractManagedProductImagesStoragePath/, "Permanent delete supports deleting managed uk-used/ & media/ Storage paths");
  assert.match(mediaLibrarySrc, /fetchLiveMediaAssetUsages/, "AdminMediaLibrary displays live references before confirming deletion");

  // =========================================================================
  // 4. PHASE 5: ALL-IPHONE PHYSICAL SIM / ESIM HARDWARE COMPATIBILITY & PRICING
  // =========================================================================
  // Accessories placed in the iPhone website section must NEVER be mistaken for iPhone handsets
  assert.equal(
    iphoneSimMod.isIphoneCatalogProduct({
      category: "Accessories",
      mainWebsiteSection: "iPhone",
      slug: "apple-magsafe-iphone-case",
      name: "Apple MagSafe iPhone Case",
    }),
    false,
    "iPhone accessories must not display the iPhone SIM pricing matrix"
  );

  // eSIM-only worldwide models (Apple Support 118569 & 108044): iPhone Air & iPhone Duo
  for (const esimOnlyWorldwide of ["iPhone Air", "iPhone Duo"]) {
    const compat = iphoneSimMod.getIphoneSimCompatibility({
      slug: esimOnlyWorldwide.toLowerCase().replace(/\s+/g, "-"),
      name: esimOnlyWorldwide,
      model: esimOnlyWorldwide,
    });
    assert.equal(compat.compatibilityMode, "esim-only-worldwide", `${esimOnlyWorldwide} is eSIM-only worldwide`);
    assert.equal(compat.supportsPhysicalSimTray, false, `${esimOnlyWorldwide} has no physical SIM tray`);
    assert.equal(compat.supportsEsimOnly, true, `${esimOnlyWorldwide} supports eSIM Only`);
  }

  // iPhone 11, 12, 13 families support Nano-SIM + eSIM (NOT "Physical SIM only"!), and NEVER factory eSIM-only
  for (const nanoAndEsimModel of ["iPhone 11 Pro Max", "iPhone 12", "iPhone 12 mini", "iPhone 13 Pro", "iPhone 13 Pro Max"]) {
    const compat = iphoneSimMod.getIphoneSimCompatibility({
      slug: nanoAndEsimModel.toLowerCase().replace(/\s+/g, "-"),
      name: nanoAndEsimModel,
      model: nanoAndEsimModel,
    });
    assert.equal(compat.supportsNanoSimAndEsim, true, `${nanoAndEsimModel} supports Nano-SIM + eSIM per Apple 118569`);
    assert.equal(compat.supportsEsimOnly, false, `${nanoAndEsimModel} does not have factory eSIM-only hardware`);
  }

  // Region-dependent models (iPhone 14–18 families, 16e, 17e): eSIM-only in specified regions, Nano-SIM + eSIM elsewhere
  for (const regionalModel of [
    "iPhone 14",
    "iPhone 14 Pro Max",
    "iPhone 15",
    "iPhone 15 Pro Max",
    "iPhone 16",
    "iPhone 16e",
    "iPhone 16 Pro Max",
    "iPhone 17",
    "iPhone 17e",
    "iPhone 17 Pro",
    "iPhone 17 Pro Max",
    "iPhone 18 Pro",
    "iPhone 18 Pro Max",
  ]) {
    const compat = iphoneSimMod.getIphoneSimCompatibility({
      slug: regionalModel.toLowerCase().replace(/\s+/g, "-"),
      name: regionalModel,
      model: regionalModel,
    });
    assert.equal(compat.appleVerified, true, `${regionalModel} is backed by official Apple 118569/108044 specs`);
    assert.equal(compat.supportsNanoSimAndEsim, true, `${regionalModel} supports Nano-SIM + eSIM in non-eSIM-only regions`);
    assert.equal(compat.supportsEsimOnly, true, `${regionalModel} supports eSIM Only in Apple-specified eSIM-only regions`);
  }

  // Future unlisted Admin-created model must NOT invent Apple A-numbers
  const futureModelCompat = iphoneSimMod.getIphoneSimCompatibility({
    slug: "iphone-19-pro",
    name: "iPhone 19 Pro",
    model: "iPhone 19 Pro",
  });
  assert.equal(futureModelCompat.appleVerified, false, "Unlisted future iPhone model must not invent Apple verification");
  assert.equal(futureModelCompat.hardwareVariants.length, 0, "Unlisted future iPhone model must never invent Apple A-numbers");

  // Test independent Physical SIM vs eSIM price switching across Brand New + UK Used iPhones
  const iphone16ProDual = {
    id: "iphone-16-pro",
    slug: "iphone-16-pro",
    name: "iPhone 16 Pro",
    category: "iPhones",
    mainWebsiteSection: "iPhone",
    brand: "Apple",
    model: "iPhone 16 Pro",
    condition: "Brand New",
    price: 16200,
    stockQuantity: 10,
    stockStatus: "In Stock",
    available: true,
    storage: ["128GB", "256GB", "512GB"],
    colors: ["Desert Titanium", "Black Titanium"],
    description: "",
    images: [{ src: "/products/iphone-16-pro.webp", alt: "iPhone 16 Pro" }],
    variants: [
      {
        id: "v-16p-256-phys",
        productId: "iphone-16-pro",
        title: "iPhone 16 Pro 256GB Physical SIM + eSIM (GB)",
        storage: "256GB",
        condition: "Brand New",
        simConfiguration: "nano-sim-esim",
        regionOfSale: "GB",
        appleModelIdentifier: "A3293",
        price: 17800,
        stockQuantity: 4,
        stockStatus: "In Stock",
        available: true,
        position: 0,
      },
      {
        id: "v-16p-256-esim",
        productId: "iphone-16-pro",
        title: "iPhone 16 Pro 256GB eSIM Only (US)",
        storage: "256GB",
        condition: "Brand New",
        simConfiguration: "esim-only",
        regionOfSale: "US",
        appleModelIdentifier: "A3083",
        price: 16900,
        stockQuantity: 3,
        stockStatus: "In Stock",
        available: true,
        position: 1,
      },
      {
        id: "v-16p-512-phys",
        productId: "iphone-16-pro",
        title: "iPhone 16 Pro 512GB Physical SIM + eSIM (GB)",
        storage: "512GB",
        condition: "Brand New",
        simConfiguration: "nano-sim-esim",
        regionOfSale: "GB",
        price: 20500,
        stockQuantity: 2,
        stockStatus: "In Stock",
        available: true,
        position: 2,
      },
    ],
  };

  const phys256 = pricingMod.resolveConfiguredPrice(iphone16ProDual, {
    storage: "256GB",
    color: "Desert Titanium",
    simConfiguration: "nano-sim-esim",
    conditionLane: "brand-new",
  });
  const esim256 = pricingMod.resolveConfiguredPrice(iphone16ProDual, {
    storage: "256GB",
    color: "Desert Titanium",
    simConfiguration: "esim-only",
    conditionLane: "brand-new",
  });
  const esim512Unconfigured = pricingMod.resolveConfiguredPrice(iphone16ProDual, {
    storage: "512GB",
    color: "Desert Titanium",
    simConfiguration: "esim-only",
    conditionLane: "brand-new",
  });

  assert.equal(phys256.purchasable, true);
  assert.equal(phys256.price, 17800);
  assert.equal(phys256.variant.id, "v-16p-256-phys");

  assert.equal(esim256.purchasable, true);
  assert.equal(esim256.price, 16900);
  assert.equal(esim256.variant.id, "v-16p-256-esim");

  assert.equal(
    esim512Unconfigured.purchasable,
    false,
    "Unconfigured 512GB eSIM must remain unavailable — never copying 512GB Physical SIM's price"
  );

  // Cart item preserves SIM configuration, region, and model ID independently per variant
  const cart1 = cartOpsMod.addCartItem(
    [],
    iphone16ProDual,
    "256GB",
    "Desert Titanium",
    1,
    esim256.variant,
    undefined,
    {
      simConfiguration: esim256.variant.simConfiguration,
      regionOfSale: esim256.variant.regionOfSale,
      appleModelIdentifier: esim256.variant.appleModelIdentifier,
    }
  );
  const cart2 = cartOpsMod.addCartItem(
    cart1,
    iphone16ProDual,
    "256GB",
    "Desert Titanium",
    1,
    phys256.variant,
    undefined,
    {
      simConfiguration: phys256.variant.simConfiguration,
      regionOfSale: phys256.variant.regionOfSale,
      appleModelIdentifier: phys256.variant.appleModelIdentifier,
    }
  );
  assert.equal(cart2.length, 2, "Physical SIM and eSIM variants of the same iPhone storage remain distinct bag lines");
  assert.equal(cartOpsMod.getItemEffectivePrice(cart2[0]), 16900);
  assert.equal(cartOpsMod.getItemEffectivePrice(cart2[1]), 17800);
  assert.equal(cart2[0].options.simConfiguration, "esim-only");
  assert.equal(cart2[1].options.simConfiguration, "nano-sim-esim");

  // Audit helper summarizes full iPhone catalogue accurately
  const auditRows = iphoneSimMod.auditIphoneCatalogSimStatus([
    iphone16ProDual,
    legacyHybridUkUsedIphone,
  ]);
  assert.equal(auditRows.length, 2);
  assert.equal(auditRows[0].configuredNanoSimEsimCount, 2);
  assert.equal(auditRows[0].configuredEsimOnlyCount, 1);
  assert.equal(auditRows[1].inventoryLane, "uk-used");
  assert.equal(auditRows[1].status, "needs-sim-classification");

  console.log("✓ All UK Used Upload, Safe Media Delete, Sourcing Redesign & All-iPhone SIM tests passed.");
}
