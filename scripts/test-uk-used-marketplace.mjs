import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

export async function testUkUsedMarketplace(projectRoot, bundle, outdir) {
  const ukUsed = await bundle(
    path.join(projectRoot, "src/catalog/ukUsedMarketplace.ts"),
    path.join(outdir, "ukUsedMarketplace.mjs")
  );
  const navBuilder = await bundle(
    path.join(projectRoot, "src/catalog/desktopNavMenuBuilder.ts"),
    path.join(outdir, "desktopNavMenuBuilder-ukused.mjs")
  );

  const makeUkImg = (id, slug, variantIds) => ({
    id,
    src: `https://cdn.buyandsellgh.test/storage/v1/object/public/product-images/uk-used/${slug}/${id}.webp`,
    alt: `${slug} real UK Used photo`,
    conditionLane: "uk-used",
    ...(variantIds ? { variantIds } : {}),
  });

  const makeBrandImg = (id, slug, variantIds) => ({
    id,
    src: `https://cdn.buyandsellgh.test/storage/v1/object/public/product-images/${slug}/${id}.webp`,
    alt: `${slug} Brand New photo`,
    conditionLane: "brand-new",
    ...(variantIds ? { variantIds } : {}),
  });

  // 1. Multi-category fixtures covering all 6 supported UK Used categories + edge cases
  const mixedIphone = {
    id: "prod-iphone-15-pro",
    slug: "iphone-15-pro",
    name: "iPhone 15 Pro",
    brand: "Apple",
    category: "iPhones",
    mainWebsiteSection: "iPhone",
    model: "iPhone 15 Pro",
    condition: "To Confirm",
    price: 16000,
    stockQuantity: 10,
    stockStatus: "In Stock",
    available: true,
    archived: false,
    storage: ["128GB", "256GB"],
    colors: ["Natural Titanium"],
    batteryHealth: "94% Original",
    warranty: "3-Month Buy & Sell GH Warranty",
    createdAt: "2026-12-10T10:00:00Z",
    images: [
      makeBrandImg("bn-15p", "iphone-15-pro", ["v-15p-bn"]),
      makeUkImg("uk-15p", "iphone-15-pro", ["v-15p-uk-128", "v-15p-uk-256"]),
      { id: "legacy-unclassified", src: "https://cdn.buyandsellgh.test/legacy-15p.webp", alt: "Legacy photo" },
      // Cross-lane assignment referencing Brand New variant must be rejected
      makeUkImg("cross-lane-bad", "iphone-15-pro", ["v-15p-bn", "v-15p-uk-128"]),
    ],
    variants: [
      { id: "v-15p-bn", productId: "prod-iphone-15-pro", condition: "Brand New", storage: "256GB", finish: "Natural Titanium", price: 18500, stockQuantity: 9, stockStatus: "In Stock", available: true },
      { id: "v-15p-uk-128", productId: "prod-iphone-15-pro", condition: "Excellent", storage: "128GB", finish: "Natural Titanium", price: 12500, stockQuantity: 2, stockStatus: "In Stock", available: true },
      { id: "v-15p-uk-256", productId: "prod-iphone-15-pro", condition: "Excellent", storage: "256GB", finish: "Natural Titanium", price: 13800, stockQuantity: 1, stockStatus: "Low Stock", available: true },
    ],
  };

  const ukUsedMac = {
    id: "prod-macbook-pro-14-m3",
    slug: "macbook-pro-14-inch-m3",
    name: "MacBook Pro 14-inch M3",
    brand: "Apple",
    category: "MacBooks",
    mainWebsiteSection: "Mac",
    model: "MacBook Pro 14-inch M3",
    condition: "Very Good",
    price: 0,
    stockQuantity: 0,
    stockStatus: "Out of Stock",
    available: true,
    archived: false,
    storage: ["512GB"],
    colors: ["Space Gray"],
    createdAt: "2026-12-12T10:00:00Z",
    images: [makeUkImg("uk-mbp", "macbook-pro-14-inch-m3", ["v-mbp-uk"])],
    variants: [
      { id: "v-mbp-uk", productId: "prod-macbook-pro-14-m3", condition: "Very Good", storage: "512GB", chip: "M3", screenSize: "14-inch", finish: "Space Gray", price: 19500, stockQuantity: 2, stockStatus: "In Stock", available: true },
    ],
  };

  const ukUsedIpad = {
    id: "prod-ipad-pro-11-m2",
    slug: "ipad-pro-11-m2",
    name: "iPad Pro 11-inch M2",
    brand: "Apple",
    category: "iPads",
    mainWebsiteSection: "iPad",
    model: "iPad Pro 11-inch M2",
    condition: "Excellent",
    price: 9800,
    stockQuantity: 2,
    stockStatus: "In Stock",
    available: true,
    archived: false,
    storage: ["256GB"],
    colors: ["Silver"],
    createdAt: "2026-12-11T10:00:00Z",
    images: [makeUkImg("uk-ipad", "ipad-pro-11-m2", ["v-ipad-uk"])],
    variants: [
      { id: "v-ipad-uk", productId: "prod-ipad-pro-11-m2", condition: "Excellent", storage: "256GB", screenSize: "11-inch", price: 9800, stockQuantity: 2, stockStatus: "In Stock", available: true },
    ],
  };

  const ukUsedWatch = {
    id: "prod-watch-ultra-2",
    slug: "apple-watch-ultra-2",
    name: "Apple Watch Ultra 2",
    brand: "Apple",
    category: "Apple Watches",
    mainWebsiteSection: "Watch",
    model: "Apple Watch Ultra 2",
    condition: "UK Used",
    price: 8900,
    stockQuantity: 1,
    stockStatus: "Low Stock",
    available: true,
    archived: false,
    storage: ["49mm GPS + Cellular"],
    colors: ["Natural Titanium"],
    createdAt: "2026-12-09T10:00:00Z",
    images: [makeUkImg("uk-watch", "apple-watch-ultra-2", ["v-watch-uk"])],
    variants: [
      { id: "v-watch-uk", productId: "prod-watch-ultra-2", condition: "UK Used", screenSize: "49mm", connectivity: "GPS + Cellular", price: 8900, stockQuantity: 1, stockStatus: "Low Stock", available: true },
    ],
  };

  const ukUsedAirpods = {
    id: "prod-airpods-pro-2",
    slug: "airpods-pro-2",
    name: "AirPods Pro 2",
    brand: "Apple",
    category: "AirPods",
    mainWebsiteSection: "AirPods",
    model: "AirPods Pro 2",
    condition: "Very Good",
    price: 2200,
    stockQuantity: 3,
    stockStatus: "In Stock",
    available: true,
    archived: false,
    storage: ["USB-C"],
    colors: ["White"],
    createdAt: "2026-12-08T10:00:00Z",
    images: [makeUkImg("uk-airpods", "airpods-pro-2", ["v-airpods-uk"])],
    variants: [
      { id: "v-airpods-uk", productId: "prod-airpods-pro-2", condition: "Very Good", storage: "USB-C", price: 2200, stockQuantity: 3, stockStatus: "In Stock", available: true },
    ],
  };

  const ukUsedOtherStandalone = {
    id: "prod-ps5-uk-used",
    slug: "playstation-5-slim-uk-used",
    name: "PlayStation 5 Slim (UK Used)",
    brand: "Sony",
    category: "Game Consoles",
    mainWebsiteSection: "Others",
    model: "PS5 Slim",
    condition: "UK Used",
    price: 6800,
    stockQuantity: 2,
    stockStatus: "In Stock",
    available: true,
    archived: false,
    storage: ["1TB"],
    colors: ["White"],
    tags: ["inventory:uk-used"],
    createdAt: "2026-12-13T10:00:00Z",
    images: [makeUkImg("uk-ps5", "playstation-5-slim-uk-used")],
    variants: [],
  };

  // Must be excluded: Brand New only
  const brandNewOnly = {
    id: "prod-iphone-18-pro",
    slug: "iphone-18-pro",
    name: "iPhone 18 Pro",
    brand: "Apple",
    category: "iPhones",
    mainWebsiteSection: "iPhone",
    model: "iPhone 18 Pro",
    condition: "Brand New",
    price: 20500,
    stockQuantity: 10,
    stockStatus: "In Stock",
    available: true,
    archived: false,
    storage: ["256GB"],
    colors: ["Standard"],
    images: [makeBrandImg("bn-18p", "iphone-18-pro", ["v-18p-bn"])],
    variants: [
      { id: "v-18p-bn", productId: "prod-iphone-18-pro", condition: "Brand New", storage: "256GB", price: 20500, stockQuantity: 10, stockStatus: "In Stock", available: true },
    ],
  };

  // Must be excluded: Draft UK Used listing (even with a valid image)
  const draftUkUsed = {
    ...ukUsedOtherStandalone,
    id: "prod-draft-uk-used",
    slug: "draft-samsung-s24-uk-used",
    name: "Samsung S24 Ultra (Draft)",
    available: false,
  };

  // Must be excluded: Published UK Used listing WITHOUT a verified UK Used image (only Brand New or legacy image)
  const ukUsedNoImage = {
    id: "prod-iphone-14-no-uk-img",
    slug: "iphone-14",
    name: "iPhone 14",
    brand: "Apple",
    category: "iPhones",
    mainWebsiteSection: "iPhone",
    model: "iPhone 14",
    condition: "Very Good",
    price: 7500,
    stockQuantity: 4,
    stockStatus: "In Stock",
    available: true,
    archived: false,
    storage: ["128GB"],
    colors: ["Midnight"],
    images: [
      makeBrandImg("bn-14", "iphone-14", ["v-14-bn"]),
      { id: "unclassified-14", src: "https://cdn.buyandsellgh.test/unclassified-14.webp", alt: "Unclassified" },
    ],
    variants: [
      { id: "v-14-bn", productId: "prod-iphone-14-no-uk-img", condition: "Brand New", storage: "128GB", price: 10500, stockQuantity: 5, stockStatus: "In Stock", available: true },
      { id: "v-14-uk", productId: "prod-iphone-14-no-uk-img", condition: "Very Good", storage: "128GB", price: 7500, stockQuantity: 4, stockStatus: "In Stock", available: true },
    ],
  };

  const catalog = [
    mixedIphone,
    ukUsedMac,
    ukUsedIpad,
    ukUsedWatch,
    ukUsedAirpods,
    ukUsedOtherStandalone,
    brandNewOnly,
    draftUkUsed,
    ukUsedNoImage,
  ];

  // Test 1: All 6 supported categories appear in the single centralized marketplace
  const listings = ukUsed.buildUkUsedMarketplaceListings(catalog);
  assert.equal(listings.length, 6, "All 6 qualifying image-verified UK Used listings across every supported category appear");
  const categories = new Set(listings.map((item) => item.category));
  assert.deepEqual(
    [...categories].sort(),
    ["airpods", "ipad", "iphone", "mac", "other", "watch"],
    "Marketplace aggregates iPhone, Mac, iPad, Watch, AirPods, and Other UK Used devices in one place"
  );

  // Test 2: Brand New listings never appear as UK Used
  assert.equal(listings.some((item) => item.productId === brandNewOnly.id), false, "Brand New-only products never appear in UK Used");

  // Test 3: UK Used cards never use Brand New, cross-lane, or legacy unclassified images
  const iphoneListing = listings.find((item) => item.productId === mixedIphone.id);
  assert.ok(iphoneListing, "Mixed-lane iPhone with verified UK Used photo appears");
  assert.deepEqual(
    iphoneListing.images.map((img) => img.id),
    ["uk-15p"],
    "Only explicitly assigned UK Used images appear; Brand New, legacy, and cross-lane images are excluded"
  );

  // Test 4: Draft listings do not appear publicly
  assert.equal(listings.some((item) => item.productId === draftUkUsed.id), false, "Draft UK Used listings are excluded from public marketplace");

  // Test 5: Listings without valid assigned UK Used images are excluded (zero empty cards)
  assert.equal(listings.some((item) => item.productId === ukUsedNoImage.id), false, "Published UK Used listings without a verified UK Used image never render empty cards");
  assert.deepEqual(ukUsed.buildUkUsedMarketplaceListings([ukUsedNoImage, brandNewOnly, draftUkUsed]), [], "Catalogue with zero image-verified UK Used listings returns empty array cleanly");

  // Test 6: Publishing a draft/image-less listing with a valid UK Used image makes it appear automatically
  const beforeReadiness = ukUsed.getUkUsedAdminPublishReadiness(ukUsedNoImage);
  assert.equal(beforeReadiness.willAppearInMarketplace, false, "Admin readiness flags image-less UK Used listing as hidden");
  assert.equal(beforeReadiness.hasVerifiedUkUsedImage, false, "Admin readiness detects missing UK Used photo");

  const updatedIphone14 = {
    ...ukUsedNoImage,
    images: [...ukUsedNoImage.images, makeUkImg("uk-14-new", "iphone-14", ["v-14-uk"])],
  };
  const afterReadiness = ukUsed.getUkUsedAdminPublishReadiness(updatedIphone14);
  assert.equal(afterReadiness.willAppearInMarketplace, true, "Once a valid UK Used photo is assigned to a published UK Used listing, readiness flips to live");
  const refreshedListings = ukUsed.buildUkUsedMarketplaceListings([...catalog.filter((p) => p.id !== ukUsedNoImage.id), updatedIphone14]);
  assert.equal(refreshedListings.length, 7, "Newly photographed published UK Used listing appears automatically in /uk-used");

  const publishedDraft = { ...draftUkUsed, available: true };
  assert.equal(ukUsed.getUkUsedAdminPublishReadiness(draftUkUsed).willAppearInMarketplace, false, "Draft with photo stays hidden before publish");
  assert.equal(ukUsed.getUkUsedAdminPublishReadiness(publishedDraft).willAppearInMarketplace, true, "Publishing draft with valid UK Used photo makes it appear automatically");

  // Test 7: Price, storage, condition, battery health (never invented), and isolated UK Used stock display accurately
  assert.equal(iphoneListing.price, 12500, "Price reflects lowest UK Used variant only (not Brand New 18,500)");
  assert.equal(iphoneListing.priceDisplay, "From GH₵ 12,500", "Multi-price UK Used listing formats with From GH₵");
  assert.equal(iphoneListing.stockQuantity, 3, "UK Used stock sums ONLY UK Used variants (2 + 1 = 3), never Brand New stock (9)");
  assert.deepEqual(iphoneListing.storages, ["128GB", "256GB"], "UK Used storage reflects UK Used variants");
  assert.equal(iphoneListing.condition, "Excellent", "Recorded grade is preserved");
  assert.equal(iphoneListing.batteryHealth, "94% Original", "Recorded battery health is displayed");
  const macListing = listings.find((item) => item.productId === ukUsedMac.id);
  assert.equal(macListing.batteryHealth, undefined, "Battery health is NEVER invented when not recorded");
  assert.equal(macListing.priceDisplay, "GH₵ 19,500", "Single-price UK Used listing displays exact selling price");

  // Test 8: Search, category filter, condition filter, and sort work accurately
  const counts = ukUsed.countUkUsedListingsByCategory(listings);
  assert.equal(counts.all, 6);
  assert.equal(counts.iphone, 1);
  assert.equal(counts.mac, 1);
  assert.equal(counts.other, 1);

  assert.equal(
    ukUsed.filterAndSortUkUsedListings(listings, { category: "mac" }).map((i) => i.slug).join(","),
    "macbook-pro-14-inch-m3",
    "Category filter isolates Mac UK Used devices"
  );
  assert.equal(
    ukUsed.filterAndSortUkUsedListings(listings, { query: "m3 512gb" }).map((i) => i.slug).join(","),
    "macbook-pro-14-inch-m3",
    "Multi-term search matches chip and storage"
  );
  assert.equal(
    ukUsed.filterAndSortUkUsedListings(listings, { query: "sony" }).map((i) => i.slug).join(","),
    "playstation-5-slim-uk-used",
    "Search matches Other UK Used devices by brand"
  );
  const priceAsc = ukUsed.filterAndSortUkUsedListings(listings, { sort: "price-asc" });
  assert.equal(priceAsc[0].slug, "airpods-pro-2", "Price low-to-high sorts lowest UK Used price first");
  assert.equal(priceAsc.at(-1).slug, "macbook-pro-14-inch-m3", "Price low-to-high sorts highest UK Used price last");

  // Test 9: Product links open the exact product and UK Used lane destination
  assert.equal(iphoneListing.buyPath, "/shop/buy-iphone/iphone-15-pro?lane=uk-used");
  assert.equal(macListing.buyPath, "/shop/buy-mac/macbook-pro-14-inch-m3?lane=uk-used");
  assert.equal(listings.find((i) => i.category === "ipad").buyPath, "/shop/buy-ipad/ipad-pro-11-m2?lane=uk-used");
  assert.equal(listings.find((i) => i.category === "watch").buyPath, "/shop/buy-watch/apple-watch-ultra-2?lane=uk-used");
  assert.equal(listings.find((i) => i.category === "airpods").buyPath, "/shop/buy-airpods/airpods-pro-2?lane=uk-used");
  assert.equal(listings.find((i) => i.category === "other").buyPath, "/product/playstation-5-slim-uk-used?lane=uk-used");

  // Test 10: Main navigation & route wiring include top-level UK Used -> /uk-used
  const headerSource = await readFile(path.join(projectRoot, "src/components/Header.tsx"), "utf8");
  assert.match(headerSource, /id:\s*"uk-used"[\s\S]*?label:\s*"UK Used"[\s\S]*?to:\s*"\/uk-used"/, "Header top-level nav exposes UK Used -> /uk-used");
  const megaMenu = navBuilder.buildDesktopMegaMenu("uk-used", catalog);
  assert.equal(megaMenu.categoryId, "uk-used", "Desktop mega menu supports top-level uk-used category");
  assert.ok(megaMenu.columns[0].items.some((item) => item.to === "/uk-used"), "UK Used mega menu links to /uk-used");
  const appSource = await readFile(path.join(projectRoot, "src/App.tsx"), "utf8");
  assert.match(appSource, /<Route path="\/uk-used" element=\{<UkUsedMarketplacePage \/>\} \/>/, "App routes /uk-used to UkUsedMarketplacePage");
  assert.match(appSource, /<Route path="\/uk-used-devices" element=\{<Navigate to="\/uk-used" replace \/>\} \/>/, "Legacy /uk-used-devices redirects to /uk-used");

  // Test 11: Duplicated customer-facing UK Used sections removed from category pages & strict no-placeholder guard across grids
  const appleShopSource = await readFile(path.join(projectRoot, "src/components/shop/AppleShopExperience.tsx"), "utf8");
  assert.doesNotMatch(appleShopSource, /data-testid="shop-uk-used-section"/, "Duplicated UK Used product grid removed from AppleShopExperience");
  assert.doesNotMatch(appleShopSource, /data-testid="shop-nav-uk-used"/, "Duplicated UK Used tab removed from AppleShopExperience");
  assert.match(appleShopSource, /navigate\(`\/uk-used\?category=\$\{category\}`/, "Legacy ?tab=uk-used redirects to centralized /uk-used");

  const storeGridSource = await readFile(path.join(projectRoot, "src/components/store/category/StoreCategoryCatalogGrid.tsx"), "utf8");
  assert.doesNotMatch(storeGridSource, /conditionFilter === "UK Used"/, "Duplicated UK Used filter tab removed from StoreCategoryCatalogGrid");

  const productGridSource = await readFile(path.join(projectRoot, "src/components/ProductGrid.tsx"), "utf8");
  assert.doesNotMatch(productGridSource, /isProductImageOptional/, "ProductGrid does not bypass image eligibility for UK Used placeholders");
  const productCardSource = await readFile(path.join(projectRoot, "src/components/ProductCard.tsx"), "utf8");
  assert.doesNotMatch(productCardSource, /isProductImageOptional/, "ProductCard does not render UK Used cards without a valid image");
  const marketplaceSource = await readFile(path.join(projectRoot, "src/components/MarketplaceCatalogue.tsx"), "utf8");
  assert.doesNotMatch(marketplaceSource, /isProductImageOptional/, "MarketplaceCatalogue does not render UK Used cards without a valid image");

  const ukUsedPageSource = await readFile(path.join(projectRoot, "src/pages/UkUsedMarketplacePage.tsx"), "utf8");
  assert.match(ukUsedPageSource, /data-testid="uk-used-empty-catalogue"/, "Marketplace renders a clean empty state when no image-verified UK Used listings exist");
  assert.doesNotMatch(ukUsedPageSource, /Photos coming soon|No product photo|ProductImagePlaceholder/, "Marketplace never renders empty image placeholder cards");

  console.log("Centralized UK Used marketplace tests passed (11/11 scenarios).");
}
