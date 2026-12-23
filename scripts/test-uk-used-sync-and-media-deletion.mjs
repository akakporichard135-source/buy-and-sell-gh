import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Automated verification suite for:
 * - Test A: Brand New -> UK Used in-place transfer (removes from Brand New, appears in /uk-used
 *           with existing info/images/price/stock untouched, never in both storefronts)
 * - Test B: UK Used -> Brand New reverse transfer (removes from /uk-used, restores to Brand New)
 * - Test C: Existing UK Used inventory restoration & general unit photo rendering under strict colour isolation
 * - Test D: Synchronized Media Library image deletion (URL matching, CMS tree stripping without broken placeholders,
 *           shared-asset selective product protection, fixed live usage product query)
 * - Test E: Preserved manual Admin controls (Add Product, Add Section, Advertising/Promotions, Storefront Manager)
 */
export async function testUkUsedSyncAndMediaDeletion({ projectRoot, bundle, outdir }) {
  console.log("Running UK Used Inventory Sync, Classification Transfer & Media Deletion tests...");

  const [
    condMod,
    ukUsedMod,
    laneMod,
    mediaLaneMod,
    colorGalleryMod,
    cmsRepoMod,
  ] = await Promise.all([
    bundle(
      path.join(projectRoot, "src/catalog/conditionIsolation.ts"),
      path.join(outdir, "conditionIsolationSync.mjs")
    ),
    bundle(
      path.join(projectRoot, "src/catalog/ukUsedMarketplace.ts"),
      path.join(outdir, "ukUsedMarketplaceSync.mjs"),
      "browser"
    ),
    bundle(
      path.join(projectRoot, "src/catalog/variantConditionLane.ts"),
      path.join(outdir, "variantConditionLaneSync.mjs")
    ),
    bundle(
      path.join(projectRoot, "src/cms/mediaLane.ts"),
      path.join(outdir, "mediaLaneSync.mjs")
    ),
    bundle(
      path.join(projectRoot, "src/utils/productColorGallery.ts"),
      path.join(outdir, "productColorGallerySync.mjs")
    ),
    bundle(
      path.join(projectRoot, "src/cms/supabaseCmsRepository.ts"),
      path.join(outdir, "supabaseCmsRepoSync.mjs"),
      "browser"
    ),
  ]);

  // =========================================================================
  // TEST A: BRAND NEW -> UK USED TRANSFER (VARIANT-BACKED & STANDALONE)
  // =========================================================================
  const brandNewIphone = {
    id: "test-iphone-16-pro-sync",
    slug: "test-iphone-16-pro-sync",
    name: "iPhone 16 Pro",
    brand: "Apple",
    category: "iPhones",
    mainWebsiteSection: "iPhone",
    model: "iPhone 16 Pro",
    condition: "Brand New",
    price: 15800,
    stockQuantity: 4,
    stockStatus: "In Stock",
    available: true,
    archived: false,
    storage: ["256GB", "512GB"],
    colors: ["Desert Titanium", "Black Titanium"],
    defaultColor: "Desert Titanium",
    tags: ["inventory:brand-new", "purchase-action:buy", "family:iphone-16"],
    images: [
      {
        id: "img-16p-1",
        src: "https://cdn.buyandsellgh.test/storage/v1/object/public/product-images/iphone-16-pro/front.jpg",
        alt: "iPhone 16 Pro front photo",
        conditionLane: "brand-new",
        variantIds: ["v-16p-256", "v-16p-512"],
      },
    ],
    variants: [
      {
        id: "v-16p-256",
        productId: "test-iphone-16-pro-sync",
        title: "256GB Nano-SIM + eSIM",
        storage: "256GB",
        condition: "Brand New",
        simConfiguration: "nano-sim-esim",
        price: 15800,
        stockQuantity: 2,
        stockStatus: "In Stock",
        available: true,
        position: 0,
      },
      {
        id: "v-16p-512",
        productId: "test-iphone-16-pro-sync",
        title: "512GB eSIM Only",
        storage: "512GB",
        condition: "Brand New",
        simConfiguration: "esim-only",
        price: 17400,
        stockQuantity: 2,
        stockStatus: "In Stock",
        available: true,
        position: 1,
      },
    ],
  };

  assert.equal(condMod.getProductConditionLane(brandNewIphone), "brand-new");
  assert.equal(condMod.isProductUkUsedOnly(brandNewIphone), false);
  assert.equal(ukUsedMod.buildUkUsedMarketplaceListings([brandNewIphone]).length, 0, "Brand New device must not appear in /uk-used");

  const toUkPlan = condMod.prepareProductLaneTransfer(brandNewIphone, "uk-used", "Excellent");
  assert.equal(toUkPlan.laneChanged, true);
  assert.equal(toUkPlan.fromLane, "brand-new");
  assert.equal(toUkPlan.toLane, "uk-used");
  assert.equal(toUkPlan.targetCondition, "Excellent");
  assert.equal(toUkPlan.variantsToUpdate.length, 2, "Both variants scheduled for condition-only update");

  const movedUkIphone = toUkPlan.product;
  assert.equal(movedUkIphone.condition, "Excellent");
  assert.ok(movedUkIphone.tags.includes("inventory:uk-used"), "inventory:uk-used tag applied");
  assert.ok(!movedUkIphone.tags.includes("inventory:brand-new"), "stale inventory:brand-new tag removed");
  assert.ok(!movedUkIphone.tags.some((t) => t.startsWith("family:")), "Brand New family tag removed on transfer to UK Used");
  // CRITICAL: Stock quantities, prices, SIM metadata & image URLs MUST be 100% preserved!
  assert.equal(movedUkIphone.stockQuantity, 4, "Parent stock quantity preserved untouched");
  assert.equal(movedUkIphone.price, 15800, "Parent price preserved untouched");
  assert.deepEqual(
    movedUkIphone.variants.map((v) => ({
      id: v.id,
      price: v.price,
      qty: v.stockQuantity,
      sim: v.simConfiguration,
      cond: v.condition,
    })),
    [
      { id: "v-16p-256", price: 15800, qty: 2, sim: "nano-sim-esim", cond: "Excellent" },
      { id: "v-16p-512", price: 17400, qty: 2, sim: "esim-only", cond: "Excellent" },
    ],
    "Variant stock quantities, prices, and SIM metadata remain untouched during transfer"
  );
  assert.equal(movedUkIphone.images[0].conditionLane, "uk-used", "Existing image remapped to uk-used without re-uploading");
  assert.deepEqual(movedUkIphone.images[0].variantIds, ["v-16p-256", "v-16p-512"]);

  // Verify mutual exclusion: gone from Brand New, live in /uk-used automatically!
  assert.equal(condMod.isProductUkUsedOnly(movedUkIphone), true, "Transferred device is exclusively UK Used");
  assert.equal(laneMod.buildConditionLaneProduct(movedUkIphone, "brand-new"), null, "Removed from Brand New configurator/hub");
  assert.equal(
    condMod.isBrandNewCardSuppressedByUkUsedTransfer(movedUkIphone, [movedUkIphone]),
    true,
    "Removed from Brand New Store / Category cards automatically"
  );

  const ukListingsAfterTransfer = ukUsedMod.buildUkUsedMarketplaceListings([movedUkIphone]);
  assert.equal(ukListingsAfterTransfer.length, 1, "Automatically appears in /uk-used marketplace");
  assert.equal(ukListingsAfterTransfer[0].slug, "test-iphone-16-pro-sync");
  assert.equal(ukListingsAfterTransfer[0].category, "iphone");
  assert.equal(ukListingsAfterTransfer[0].price, 15800);
  assert.equal(ukListingsAfterTransfer[0].stockQuantity, 4);
  assert.equal(ukListingsAfterTransfer[0].primaryImage.src, brandNewIphone.images[0].src, "Displays existing image automatically");

  // Standalone non-Apple product transfer (Others -> UK Used -> Others)
  const standaloneBrandNew = {
    id: "test-pixel-10-pro",
    slug: "test-pixel-10-pro",
    name: "Google Pixel 10 Pro",
    brand: "Google",
    category: "Others",
    mainWebsiteSection: "Others",
    model: "Pixel 10 Pro",
    condition: "Brand New",
    price: 10000,
    stockQuantity: 3,
    stockStatus: "In Stock",
    available: true,
    archived: false,
    storage: ["256GB"],
    colors: ["Obsidian"],
    tags: ["inventory:brand-new"],
    images: [
      {
        id: "img-px-1",
        src: "https://cdn.buyandsellgh.test/storage/v1/object/public/product-images/pixel/1.jpg",
        alt: "Google Pixel 10 Pro",
        conditionLane: "brand-new",
      },
    ],
    variants: [],
  };
  const standaloneToUk = condMod.prepareProductLaneTransfer(standaloneBrandNew, "uk-used", "UK Used");
  assert.equal(condMod.isProductUkUsedOnly(standaloneToUk.product), true);
  const standaloneUkList = ukUsedMod.buildUkUsedMarketplaceListings([standaloneToUk.product]);
  assert.equal(standaloneUkList.length, 1, "Standalone Others device transferred to UK Used appears in /uk-used under Other Devices");
  assert.equal(standaloneUkList[0].category, "other");
  assert.equal(standaloneUkList[0].stockQuantity, 3);

  // =========================================================================
  // TEST B: UK USED -> BRAND NEW REVERSE TRANSFER
  // =========================================================================
  const backToBrandNewPlan = condMod.prepareProductLaneTransfer(movedUkIphone, "brand-new", "Brand New");
  assert.equal(backToBrandNewPlan.laneChanged, true);
  assert.equal(backToBrandNewPlan.fromLane, "uk-used");
  assert.equal(backToBrandNewPlan.toLane, "brand-new");
  assert.equal(backToBrandNewPlan.variantsToUpdate.length, 2);

  const restoredBrandNew = backToBrandNewPlan.product;
  assert.equal(restoredBrandNew.condition, "Brand New");
  assert.ok(restoredBrandNew.tags.includes("inventory:brand-new"));
  assert.ok(!restoredBrandNew.tags.includes("inventory:uk-used"));
  assert.equal(restoredBrandNew.images[0].conditionLane, "brand-new");
  assert.equal(restoredBrandNew.stockQuantity, 4, "Stock preserved on reverse transfer");
  assert.equal(condMod.isProductUkUsedOnly(restoredBrandNew), false);
  assert.equal(ukUsedMod.buildUkUsedMarketplaceListings([restoredBrandNew]).length, 0, "Disappears from /uk-used after reverse transfer");
  const bnView = laneMod.buildConditionLaneProduct(restoredBrandNew, "brand-new");
  assert.ok(bnView && bnView.variants.length === 2, "Returns cleanly to Brand New storefront");

  // =========================================================================
  // TEST C: EXISTING UK USED INVENTORY & GENERAL PHOTO UNDER STRICT ISOLATION
  // =========================================================================
  // General unassigned UK Used photo on multi-colour UK Used device must render (not show empty placeholder)
  const ukGalleryGeneral = colorGalleryMod.resolveColorGallery({
    product: { ...movedUkIphone, conditionLane: "uk-used" },
    slug: movedUkIphone.slug,
    selectedColor: "Black Titanium",
    strictColorIsolation: true,
  });
  assert.equal(
    ukGalleryGeneral.images.length,
    1,
    "Multi-colour UK Used listing with general unit photo displays that real photo instead of empty state"
  );
  assert.equal(ukGalleryGeneral.mainImage.src, brandNewIphone.images[0].src);

  // Product-derived UK Used media item shows in UK Used Media Library, NEVER in Brand New picker
  const derivedUkMediaItem = {
    id: "media-ukprod-iphone-14-pro-0",
    title: "iPhone 14 Pro (UK Used)",
    filename: "1792259367002-iphone-14-pro.jpg",
    url: "https://cdn.buyandsellgh.test/storage/v1/object/public/product-images/iphone-14-pro/1792259367002-iphone-14-pro.jpg",
    storagePath: "iphone-14-pro/1792259367002-iphone-14-pro.jpg",
    category: "product",
    conditionLane: "uk-used",
    alt: "iPhone 14 Pro UK Used",
  };
  assert.equal(mediaLaneMod.getMediaItemConditionLane(derivedUkMediaItem), "uk-used");
  assert.equal(mediaLaneMod.isVerifiedUkUsedMediaItem(derivedUkMediaItem), true);
  assert.equal(mediaLaneMod.filterMediaItemsByLane([derivedUkMediaItem], "uk-used").length, 1);
  assert.equal(mediaLaneMod.filterMediaItemsByLane([derivedUkMediaItem], "brand-new").length, 0);

  // =========================================================================
  // TEST D: SYNCHRONIZED IMAGE DELETION & SHARED-ASSET PROTECTION
  // =========================================================================
  const sharedUrl = "https://cdn.buyandsellgh.test/storage/v1/object/public/product-images/uk-used/media/shared-photo.jpg";
  const unrelatedUrl = "https://cdn.buyandsellgh.test/storage/v1/object/public/product-images/uk-used/media/keep-me.jpg";
  const sharedMediaItem = {
    id: "media-shared-1",
    title: "Shared Unit Photo",
    filename: "shared-photo.jpg",
    url: sharedUrl,
    storagePath: "uk-used/media/shared-photo.jpg",
    mimeType: "image/jpeg",
    category: "product",
    conditionLane: "uk-used",
    alt: "Shared photo",
  };

  const matcher = cmsRepoMod.createMediaUrlMatcher(sharedMediaItem);
  assert.equal(matcher(sharedUrl), true);
  assert.equal(matcher(`${sharedUrl}?v=2`), true);
  assert.equal(matcher("uk-used/media/shared-photo.jpg"), true);
  assert.equal(matcher(unrelatedUrl), false, "Unrelated image URL must never match deleted asset");

  // CMS deep tree stripping removes gallery objects cleanly and clears image fields without touching unrelated content
  const cmsFixture = {
    hero: { title: "Keep Title", image: sharedUrl, mobileImage: unrelatedUrl },
    gallery: [
      { id: "g1", src: sharedUrl, alt: "Delete me" },
      { id: "g2", src: unrelatedUrl, alt: "Keep me" },
    ],
  };
  const stripped = cmsRepoMod.stripMatchingMediaFromCmsTree(cmsFixture, matcher);
  assert.equal(stripped.changed, true);
  assert.equal(stripped.value.hero.title, "Keep Title", "Non-image CMS text stays untouched");
  assert.equal(stripped.value.hero.image, "", "Deleted image field cleared to empty string");
  assert.equal(stripped.value.hero.mobileImage, unrelatedUrl, "Unrelated mobile image preserved");
  assert.deepEqual(
    stripped.value.gallery.map((g) => g.id),
    ["g2"],
    "Deleted gallery entry removed cleanly without leaving a broken placeholder object"
  );

  // Structured usages capture productId & productSlug for selective unlinking on shared images
  const sharedProdA = {
    ...movedUkIphone,
    id: "prod-a",
    slug: "prod-a",
    name: "Product A",
    images: [{ id: "a1", src: sharedUrl, alt: "A", conditionLane: "uk-used" }],
  };
  const sharedProdB = {
    ...movedUkIphone,
    id: "prod-b",
    slug: "prod-b",
    name: "Product B",
    images: [{ id: "b1", src: sharedUrl, alt: "B", conditionLane: "uk-used" }],
  };
  const sharedUsages = cmsRepoMod.getMediaAssetUsages(sharedMediaItem, null, null, null, {
    products: [sharedProdA, sharedProdB],
  });
  const matchedProdIds = new Set(sharedUsages.map((u) => u.productId).filter(Boolean));
  assert.deepEqual([...matchedProdIds].sort(), ["prod-a", "prod-b"], "Shared asset accurately identifies both referencing products");

  // =========================================================================
  // TEST E: SOURCE INVARIANTS FOR ADMIN CONTROLS & SYNC PIPELINES
  // =========================================================================
  const [
    cmsRepoSrc,
    mediaLibSrc,
    productMgrSrc,
    homepageMgrSrc,
    storefrontMgrSrc,
    othersPageSrc,
    storeLatestSrc,
    storeTilesSrc,
    cartContextSrc,
    genericBuySrc,
    pdpSrc,
  ] = await Promise.all([
    readFile(path.join(projectRoot, "src/cms/supabaseCmsRepository.ts"), "utf8"),
    readFile(path.join(projectRoot, "src/pages/admin/AdminMediaLibrary.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/pages/admin/AdminProductManager.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/pages/admin/AdminHomepageManager.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/pages/admin/AdminStorefrontManager.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/pages/OthersPage.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/store/StoreLatestCarousel.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/store/StoreEditorialAndProductTiles.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/context/CartContext.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/buy/GenericBuyExperience.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/pages/ProductDetailsPage.tsx"), "utf8"),
  ]);

  assert.doesNotMatch(
    cmsRepoSrc,
    /\.from\("products"\)\.select\("id, slug, name, images, color_images"\)/,
    "Broken non-existent color_images column query must be fixed"
  );
  assert.match(cmsRepoSrc, /unlinkMediaAssetReferences/, "Repository implements website-wide synchronized image unlinking");
  assert.match(mediaLibSrc, /media-unlink-selected-products-btn/, "Media Library supports selective product unassignment for shared images");
  assert.match(mediaLibSrc, /media-delete-sync-everywhere-btn/, "Media Library supports synchronized website-wide image deletion");
  assert.match(productMgrSrc, /admin-lane-transfer-banner/, "Admin Product Manager allows in-place Brand New <-> UK Used transfer");
  assert.match(productMgrSrc, /syncProductVariantConditionsForLaneTransfer/, "Admin Product Manager syncs variant condition lane without touching stock");
  assert.match(productMgrSrc, /Create Separate/, "Admin Product Manager still preserves optional separate counterpart creation");
  assert.match(homepageMgrSrc, /addSectionModalOpen/, "Admin Homepage Manager preserves manual Add Section control");
  assert.match(homepageMgrSrc, /HomepageSectionBuilder/, "Admin Homepage Manager preserves HomepageSectionBuilder");
  assert.match(homepageMgrSrc, /serviceFlyers/, "Admin Homepage Manager preserves promotional/advertising flyers");
  assert.match(storefrontMgrSrc, /StorePageSectionBuilder/, "Admin Storefront Manager preserves manual Store section builder");
  assert.match(othersPageSrc, /isProductUkUsedOnly/, "OthersPage excludes UK Used devices automatically");
  assert.match(storeLatestSrc, /isBrandNewCardSuppressedByUkUsedTransfer/, "StoreLatestCarousel suppresses Brand New cards moved to UK Used");
  assert.match(storeTilesSrc, /isBrandNewCardSuppressedByUkUsedTransfer/, "StoreEditorialAndProductTiles suppresses Brand New tiles moved to UK Used");
  assert.match(
    cartContextSrc,
    /const laneProduct = conditionLane\s*\?\s*buildConditionLaneProduct\(liveProduct, conditionLane\)\s*:\s*null;[\s\S]*?getPublicPurchaseAction\(purchaseCheckTarget\) !== "buy"/,
    "CartContext evaluates purchase action against the active condition-lane product so UK Used variant-backed MacBooks/AirPods add to bag"
  );
  assert.match(
    genericBuySrc,
    /effectiveProduct\.conditionLane \? \{ conditionLane: effectiveProduct\.conditionLane \}/,
    "GenericBuyExperience forwards conditionLane when adding UK Used items to bag"
  );
  assert.match(
    pdpSrc,
    /product\.conditionLane \? \{ conditionLane: product\.conditionLane \}/,
    "ProductDetailsPage forwards conditionLane when adding UK Used items to bag"
  );

  // Apple Watch UK Used variant (storage: null, screenSize: "49mm", connectivity: "GPS + Cellular")
  const variantSelMod = await bundle(
    path.join(projectRoot, "src/utils/variantSelection.ts"),
    path.join(outdir, "variantSelection.mjs")
  );
  const ukWatchUltra = {
    ...brandNewIphone,
    id: "apple-watch-ultra",
    slug: "apple-watch-ultra",
    name: "Apple Watch Ultra",
    category: "Apple Watches",
    condition: "Very Good",
    stockQuantity: 0,
    stockStatus: "Out of Stock",
    storage: ["GPS + Cellular"],
    colors: ["Natural Titanium"],
    images: [{ id: "w-1", src: "https://cdn.test/watch-ultra.jpg", alt: "Watch Ultra", conditionLane: "uk-used", variantIds: ["v-watch-49"] }],
    variants: [
      {
        id: "v-watch-49",
        productId: "apple-watch-ultra",
        title: "Apple Watch Ultra 49mm GPS + Cellular (Very Good)",
        storage: "",
        screenSize: "49mm",
        connectivity: "GPS + Cellular",
        condition: "Very Good",
        price: 7800,
        stockQuantity: 10,
        stockStatus: "In Stock",
        available: true,
        position: 0,
      },
    ],
  };
  const watchRes = variantSelMod.resolveProductSelection(ukWatchUltra, {
    storage: "49mm / GPS + Cellular",
    color: "Natural Titanium / Ocean Band (Midnight, M/L)",
    finish: "Natural Titanium",
    screenSize: "49mm",
    connectivity: "GPS + Cellular",
    condition: "Very Good",
    conditionLane: "uk-used",
    variantId: "v-watch-49",
  });
  assert.equal(watchRes.purchasable, true, "UK Used Apple Watch Ultra with screenSize+connectivity and null storage must be purchasable");
  assert.equal(watchRes.price, 7800, "UK Used Apple Watch Ultra resolves exact recorded price GH₵7,800");
  assert.equal(watchRes.effectiveStock, 10, "UK Used Apple Watch Ultra resolves variant stock even when parent stock is 0");

  console.log("UK Used inventory sync, classification transfer & synchronized media deletion tests passed!");
}
