import assert from "node:assert/strict";
import { readFile, mkdtemp, rm } from "node:fs/promises";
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
    loader: {
      ".webp": "text",
      ".png": "text",
      ".jpg": "text",
      ".jpeg": "text",
      ".svg": "text",
      ".avif": "text",
    },
    logLevel: "silent",
  });
  return import(pathToFileURL(outfile).href);
}

export async function testCampaignBannerTradeInAndServices() {
  console.log("Running Campaign Banner, Unified Trade-In & Customer Service Forms tests...");
  const outdir = await mkdtemp(path.join(os.tmpdir(), "buysell-campaign-tradein-"));

  try {
    // =========================================================================
    // 1. DYNAMIC CAMPAIGN / ANNOUNCEMENT BANNER TESTS
    // =========================================================================
    const announcementMod = await bundle(
      path.join(projectRoot, "src/promotions/announcementCampaigns.ts"),
      path.join(outdir, "announcementCampaigns.mjs")
    );
    const { getActiveAnnouncementCampaigns } = announcementMod;

    const now = new Date("2026-12-23T16:30:00.000Z");

    const baseCampaign = {
      id: "promo-holiday-active",
      slug: "holiday-accra-offer",
      title: "Holiday Accra Offer",
      shortDescription: "Save GH₵ 500 on selected Brand New iPhones.",
      detailedDescription: "Holiday campaign",
      promotionType: "fixed_discount",
      status: "active",
      isEnabled: true,
      startDate: "2026-12-01T00:00:00.000Z",
      endDate: "2026-12-31T23:59:59.000Z",
      timezone: "Africa/Accra",
      priority: 10,
      allowStacking: false,
      eligibleProductIds: [],
      eligibleCategory: "all",
      minOrderSubtotal: 0,
      discountPercent: null,
      discountAmount: 500,
      promotionalPrice: null,
      giftProductId: null,
      giftProductName: null,
      giftProductSlug: null,
      giftProductImage: null,
      giftQuantityPerPurchase: 1,
      maxGiftsPerOrder: 1,
      giftStockQuantity: 0,
      giftStockAlertThreshold: 5,
      bundleRequiredProductIds: [],
      bundleDiscountAmount: null,
      bundleDiscountPercent: null,
      desktopFlyerUrl: "",
      mobileFlyerUrl: "",
      flyerAltText: "",
      ctaText: "Shop Holiday Offer",
      ctaDestination: "/offers#holiday-accra-offer",
      displayOrder: 1,
      showOnAnnouncementBar: true,
      announcementBarText: "Holiday Offer: Save GH₵ 500 on selected iPhones in Accra.",
      showOnHomepageCarousel: true,
      showOnOffersPage: true,
      totalRedemptionLimit: 20,
      currentRedemptions: 3,
      customerRedemptionLimit: 1,
      viewCount: 0,
      clickCount: 0,
      ordersCount: 0,
      totalDiscountGiven: 0,
      totalGiftsAllocated: 0,
      totalAttributedSales: 0,
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    };

    // Empty state -> zero items (never hardcoded fallbacks)
    assert.deepEqual(
      getActiveAnnouncementCampaigns([], now),
      [],
      "Empty promotions list must hide the campaign banner completely"
    );

    // Active, published, in-window campaign -> displays exact text & destination
    const activeItems = getActiveAnnouncementCampaigns([baseCampaign], now);
    assert.equal(activeItems.length, 1, "Active published announcement campaign appears");
    assert.equal(
      activeItems[0].text,
      "Holiday Offer: Save GH₵ 500 on selected iPhones in Accra."
    );
    assert.equal(activeItems[0].destination, "/offers#holiday-accra-offer");
    assert.equal(activeItems[0].ctaLabel, "Shop Holiday Offer");

    // Active campaign with showOnAnnouncementBar=true and empty announcementBarText falls back to real campaign title/shortDescription
    const fallbackTitleItems = getActiveAnnouncementCampaigns(
      [{ ...baseCampaign, announcementBarText: "" }],
      now
    );
    assert.equal(fallbackTitleItems.length, 1);
    assert.equal(fallbackTitleItems[0].text, "Save GH₵ 500 on selected Brand New iPhones.");

    // Expired campaign (endDate in past) -> hidden
    assert.deepEqual(
      getActiveAnnouncementCampaigns(
        [{ ...baseCampaign, endDate: "2026-12-20T23:59:59.000Z" }],
        now
      ),
      [],
      "Expired campaign must not display in the campaign banner"
    );

    // Scheduled / future campaign (startDate in future) -> hidden
    assert.deepEqual(
      getActiveAnnouncementCampaigns(
        [{ ...baseCampaign, startDate: "2026-12-25T00:00:00.000Z" }],
        now
      ),
      [],
      "Future scheduled campaign must not display before its start date"
    );

    // Draft / paused / disabled / showOnAnnouncementBar=false / exhausted -> all hidden
    for (const [label, override] of [
      ["draft status", { status: "draft" }],
      ["paused status", { status: "paused" }],
      ["expired status", { status: "expired" }],
      ["isEnabled=false", { isEnabled: false }],
      ["showOnAnnouncementBar=false", { showOnAnnouncementBar: false }],
      ["redemption limit reached", { totalRedemptionLimit: 10, currentRedemptions: 10 }],
    ]) {
      assert.deepEqual(
        getActiveAnnouncementCampaigns([{ ...baseCampaign, ...override }], now),
        [],
        `Campaign with ${label} must be hidden from the top banner`
      );
    }

    // Multiple active campaigns sort by displayOrder then priority
    const multi = getActiveAnnouncementCampaigns(
      [
        { ...baseCampaign, id: "second", displayOrder: 2, announcementBarText: "Second" },
        { ...baseCampaign, id: "first", displayOrder: 1, announcementBarText: "First" },
      ],
      now
    );
    assert.deepEqual(
      multi.map((m) => m.id),
      ["first", "second"],
      "Active announcement campaigns respect displayOrder"
    );

    // =========================================================================
    // 2. UNIFIED TRADE-IN ENTRY CONTEXT & URL PRESERVATION
    // =========================================================================
    const tradeInLinksMod = await bundle(
      path.join(projectRoot, "src/utils/tradeInLinks.ts"),
      path.join(outdir, "tradeInLinks.mjs")
    );
    const { buildTradeInUrl, parseTradeInContext, TRADE_IN_CANONICAL_PATH } = tradeInLinksMod;

    assert.equal(TRADE_IN_CANONICAL_PATH, "/sell-your-device");
    assert.equal(buildTradeInUrl(), "/sell-your-device");

    const prodUrl = buildTradeInUrl({
      action: "trade-in",
      productName: "iPhone 18 Pro Max",
      productSlug: "iphone-18-pro-max",
      storage: "512GB",
      color: "Deep Burgundy",
      source: "configurator",
    });
    assert.ok(prodUrl.startsWith("/sell-your-device?"), "Product trade-in URL targets canonical /sell-your-device");

    const parsedProd = parseTradeInContext(new URLSearchParams(prodUrl.split("?")[1]));
    assert.equal(parsedProd.desiredAction, "Trade-In");
    assert.equal(parsedProd.hasProductContext, true);
    assert.equal(parsedProd.formattedTargetProduct, "iPhone 18 Pro Max (512GB · Deep Burgundy)");
    assert.equal(parsedProd.targetProductSlug, "iphone-18-pro-max");
    assert.equal(parsedProd.entrySource, "configurator");

    // Legacy ?mode=upgrade and ?mode=sell links normalize cleanly
    const legacyUpgrade = parseTradeInContext(new URLSearchParams("mode=upgrade"));
    assert.equal(legacyUpgrade.desiredAction, "Trade-In");
    assert.equal(legacyUpgrade.hasProductContext, false);

    const legacySell = parseTradeInContext(new URLSearchParams("mode=sell"));
    assert.equal(legacySell.desiredAction, "Sell");

    // Direct visit defaults to Sell with no forced product context
    const direct = parseTradeInContext(new URLSearchParams(""));
    assert.equal(direct.desiredAction, "Sell");
    assert.equal(direct.hasProductContext, false);

    // =========================================================================
    // 3. SOURCE INVARIANTS: CAMPAIGN BANNER, UNIFIED TRADE-IN & SERVICE FORMS
    // =========================================================================
    const [
      promoBarSrc,
      promoRepoSrc,
      homePageSrc,
      storeRibbonSrc,
      appSrc,
      sellTradeSrc,
      checkoutTradeInSrc,
      masterTradeInSrc,
      buyJourneySrc,
      buyPrimSrc,
      configuratorSrc,
      pdpSrc,
      successFormSrc,
      serviceBookingSrc,
      repairsSrc,
      installmentSrc,
      preOrderSrc,
      giftCardsSrc,
      referSrc,
      contactSrc,
    ] = await Promise.all([
      readFile(path.join(projectRoot, "src/components/promotions/PromotionalAnnouncementBar.tsx"), "utf8"),
      readFile(path.join(projectRoot, "src/promotions/supabasePromotionsRepository.ts"), "utf8"),
      readFile(path.join(projectRoot, "src/pages/HomePage.tsx"), "utf8"),
      readFile(path.join(projectRoot, "src/components/store/StorePromoRibbon.tsx"), "utf8"),
      readFile(path.join(projectRoot, "src/App.tsx"), "utf8"),
      readFile(path.join(projectRoot, "src/pages/SellTradePage.tsx"), "utf8"),
      readFile(path.join(projectRoot, "src/components/checkout/CheckoutTradeInSection.tsx"), "utf8"),
      readFile(path.join(projectRoot, "src/components/tradein/MasterTradeInFormFields.tsx"), "utf8"),
      readFile(path.join(projectRoot, "src/context/BuyJourneyContext.tsx"), "utf8"),
      readFile(path.join(projectRoot, "src/components/buy/BuyPrimitives.tsx"), "utf8"),
      readFile(path.join(projectRoot, "src/components/buy/AppleDeviceConfigurator.tsx"), "utf8"),
      readFile(path.join(projectRoot, "src/pages/ProductDetailsPage.tsx"), "utf8"),
      readFile(path.join(projectRoot, "src/components/SuccessForm.tsx"), "utf8"),
      readFile(path.join(projectRoot, "src/components/ServiceBookingPage.tsx"), "utf8"),
      readFile(path.join(projectRoot, "src/pages/RepairsPage.tsx"), "utf8"),
      readFile(path.join(projectRoot, "src/pages/InstallmentPage.tsx"), "utf8"),
      readFile(path.join(projectRoot, "src/pages/DeviceRequestPage.tsx"), "utf8"),
      readFile(path.join(projectRoot, "src/pages/GiftCardsPage.tsx"), "utf8"),
      readFile(path.join(projectRoot, "src/pages/ReferFriendPage.tsx"), "utf8"),
      readFile(path.join(projectRoot, "src/pages/ContactPage.tsx"), "utf8"),
    ]);

    // Campaign banner invariants
    assert.doesNotMatch(promoBarSrc, /default-tradein|default-offers/, "PromotionalAnnouncementBar must never inject hardcoded fallback announcements");
    assert.match(promoBarSrc, /if \(announcements\.length === 0\) return null;/, "PromotionalAnnouncementBar returns null when no active campaign exists");
    assert.match(promoBarSrc, /refreshPromotions/, "PromotionalAnnouncementBar revalidates promotions on mount");
    assert.doesNotMatch(promoRepoSrc, /parsed\.length > 0 \? parsed : defaultPromotions/, "Promotions repository must never resurrect defaultPromotions over empty Supabase state");
    assert.doesNotMatch(homePageSrc, /className="home-ref-announcement" style=\{\{ opacity: 0/, "HomePage must not render an empty invisible announcement spacer");
    assert.match(storeRibbonSrc, /Array\.isArray\(activeConfig\?\.promoRibbonSlides\)/, "StorePromoRibbon respects explicit empty CMS slide arrays");

    // Unified Trade-In route & entry point invariants
    assert.match(appSrc, /path="\/sell-your-device"\s+element=\{<SellTradePage \/>\}/, "/sell-your-device renders unified SellTradePage");
    assert.match(appSrc, /path="\/sell-or-trade"\s+element=\{<SellTradePage \/>\}/, "/sell-or-trade renders the exact same unified SellTradePage");
    assert.match(appSrc, /path="\/trade-in"\s+element=\{<RedirectPreservingSearch to="\/sell-your-device" \/>\}/, "/trade-in redirects preserving query params");
    assert.match(appSrc, /path="\/sell-trade"\s+element=\{<RedirectPreservingSearch to="\/sell-your-device" \/>\}/, "/sell-trade redirects preserving query params");
    assert.doesNotMatch(buyPrimSrc, /Select your trade-in device category/, "Conflicting unsubmitted mini trade-in selector removed from BuyTradeInStep");
    assert.match(buyPrimSrc, /buildTradeInUrl/, "BuyTradeInStep links to unified Trade-In form with product context");
    assert.match(configuratorSrc, /cfg-standalone-trade-in-link/, "AppleDeviceConfigurator links to unified Trade-In form preserving product context");
    assert.match(pdpSrc, /pdp-trade-in-link/, "ProductDetailsPage links to unified Trade-In form preserving product context");

    // Verify Master Trade-In Experience is shared identically across Checkout and /sell-your-device
    assert.match(checkoutTradeInSrc, /MasterTradeInFormFields/, "CheckoutTradeInSection renders shared MasterTradeInFormFields");
    assert.match(sellTradeSrc, /MasterTradeInFormFields/, "SellTradePage renders the exact same shared MasterTradeInFormFields");
    assert.match(sellTradeSrc, /trade-in-order-review/, "SellTradePage renders sticky Order Review / Trade-In Review sidebar");
    assert.match(sellTradeSrc, /sidebar-trade-in-summary/, "SellTradePage renders gold Physical Trade-In Attached summary");
    assert.match(sellTradeSrc, /GH₵ 0 deducted today/, "SellTradePage clearly states GH₵ 0 deducted today until physical inspection");
    assert.match(sellTradeSrc, /validateCheckoutTradeInDraft/, "SellTradePage enforces full physical inspection & declaration validation");
    assert.match(buyJourneySrc, /options\?\.tradeIn === "Yes"/, "BuyJourneyContext auto-enables Checkout Trade-In when selected in configurator");

    // Verify MasterTradeInFormFields includes all 6 required sections (A–F) in exact order
    const masterSections = [
      "A. Device Information",
      "B. Declared Device Condition",
      "Basic Function Check",
      "Known Faults or Issues",
      "C. Included Accessories",
      "D. Physical Inspection Arrangement",
      "E. Device Photographs",
      "<ServicePhotoField",
      "F. Customer Trade-In Declaration",
      'data-testid="ti-declaration-checkbox"',
    ];
    let lastPos = -1;
    for (const token of masterSections) {
      const idx = masterTradeInSrc.indexOf(token);
      assert.ok(idx > lastPos, `MasterTradeInFormFields section "${token}" must appear in sequence (found at ${idx}, prev ${lastPos})`);
      lastPos = idx;
    }

    // Verify all rawDetails keys submitted by SellTradePage satisfy Production submit_service_request RPC constraints (<= 32 keys, alphanumeric camelCase, no forbidden keys)
    const rawDetailsBlock = sellTradeSrc.match(/const rawDetails: Record<string, string> = \{([\s\S]*?)\};/);
    assert.ok(rawDetailsBlock, "SellTradePage constructs explicit rawDetails map for submitServiceRequest");
    const sellTradeKeys = [...rawDetailsBlock[1].matchAll(/^\s*([A-Za-z0-9_]+)\s*:/gm)].map((m) => m[1]);
    assert.ok(sellTradeKeys.length >= 18 && sellTradeKeys.length <= 32, `SellTradePage sends ${sellTradeKeys.length} keys (within Production RPC 32-key limit)`);
    for (const key of sellTradeKeys) {
      assert.match(key, /^[A-Za-z][A-Za-z0-9]{0,39}$/, `SellTradePage RPC key "${key}" matches Production regex`);
      assert.doesNotMatch(key, /(pin|password|cvv|cardnumber)/i, `SellTradePage RPC key "${key}" is never forbidden`);
    }

    // Verify SuccessForm validation, anti-duplicate submission, and zero setTimeout
    assert.doesNotMatch(successFormSrc, /setTimeout\(/, "SuccessForm must never use setTimeout to simulate submission");
    assert.match(successFormSrc, /PHONE_REGEX/, "SuccessForm validates phone numbers matching Production RPC");
    assert.match(successFormSrc, /EMAIL_REGEX/, "SuccessForm validates optional email format");
    assert.match(successFormSrc, /inFlight\.current/, "SuccessForm prevents duplicate submissions while in flight");
    assert.match(successFormSrc, /service-request-confirmation/, "SuccessForm displays accessible confirmation state with reference");

    // Verify upgraded photo preview field
    assert.match(serviceBookingSrc, /URL\.createObjectURL/, "ServicePhotoField renders live image previews");
    assert.match(serviceBookingSrc, /URL\.revokeObjectURL/, "ServicePhotoField revokes preview URLs cleanly");
    assert.match(serviceBookingSrc, /name="selectedPhotos"/, "ServicePhotoField summarizes selected photos cleanly for Admin");

    // Verify ALL form field `name="..."` across ALL other 6 service pages satisfy Production submit_service_request RPC key constraints
    const rpcKeyRegex = /^[A-Za-z][A-Za-z0-9]{0,39}$/;
    const forbiddenKeyRegex = /(pin|password|cvv|cardnumber)/i;
    const allServicePages = [
      ["RepairsPage", repairsSrc],
      ["InstallmentPage", installmentSrc],
      ["DeviceRequestPage", preOrderSrc],
      ["GiftCardsPage", giftCardsSrc],
      ["ReferFriendPage", referSrc],
      ["ContactPage", contactSrc],
    ];
    for (const [pageName, src] of allServicePages) {
      const matches = [...src.matchAll(/\bname="([^"]+)"/g)].map((m) => m[1]);
      assert.ok(matches.length >= 4, `${pageName} defines customer form fields`);
      for (const fieldName of matches) {
        if (fieldName === "images") continue; // file input skipped by payload builder
        assert.match(
          fieldName,
          rpcKeyRegex,
          `${pageName} field "${fieldName}" must match Production submit_service_request key regex`
        );
        assert.doesNotMatch(
          fieldName,
          forbiddenKeyRegex,
          `${pageName} field "${fieldName}" must never trigger Production RPC forbidden-key rejection`
        );
      }
    }

    // =========================================================================
    // 4. SITE-WIDE AVAILABILITY-AWARE PRODUCT CARD PRICING TESTS
    // =========================================================================
    const pricingMod = await bundle(
      path.join(projectRoot, "src/utils/productPricing.ts"),
      path.join(outdir, "productPricing.mjs")
    );

    const iphone18ProMaxMixedStock = {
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
        { id: "v-oos", storage: "256GB", color: "Deep Burgundy", price: 15000, stockQuantity: 0, available: true },
        { id: "v-esim", storage: "512GB", color: "Deep Burgundy", price: 19400, stockQuantity: 2, available: true },
        { id: "v-sim", storage: "512GB", color: "Deep Burgundy", price: 22000, stockQuantity: 2, available: true },
      ],
    };
    const mixPrice = pricingMod.resolveStorefrontCardPrice(iphone18ProMaxMixedStock);
    assert.equal(mixPrice.isAvailable, true, "In-stock iPhone 18 Pro Max is available");
    assert.equal(mixPrice.priceText, "From GH₵ 19,400", "Out-of-stock cheaper variant never pollutes starting price");

    const oosIphone = {
      ...iphone18ProMaxMixedStock,
      id: "iphone-18-pro",
      slug: "iphone-18-pro",
      name: "iPhone 18 Pro",
      stockStatus: "Out of Stock",
      stockQuantity: 0,
      variants: [
        { id: "v-1", storage: "256GB", color: "Silver", price: 18500, stockQuantity: 0, available: false },
      ],
    };
    const oosPrice = pricingMod.resolveStorefrontCardPrice(oosIphone);
    assert.equal(oosPrice.isOutOfStock, true);
    assert.equal(oosPrice.isAvailable, false);
    assert.equal(oosPrice.priceText, "Contact for Price");
    assert.equal(oosPrice.statusWithPrice, "Out of Stock · Contact for Price");
    assert.equal(oosPrice.availabilityBadge, "Out of Stock");

    const preOrderOosPrice = pricingMod.resolveStorefrontCardPrice(oosIphone, { isPreOrder: true });
    assert.equal(preOrderOosPrice.priceText, "Pre-order · Contact for Price");
    assert.equal(preOrderOosPrice.availabilityBadge, "Pre-order");

    const soldProduct = {
      ...iphone18ProMaxMixedStock,
      id: "iphone-11-pro-max",
      slug: "iphone-11-pro-max",
      stockStatus: "Sold",
      stockQuantity: 0,
      variants: [],
    };
    const soldPrice = pricingMod.resolveStorefrontCardPrice(soldProduct);
    assert.equal(soldPrice.isOutOfStock, true);
    assert.equal(soldPrice.availabilityBadge, "Sold");
    assert.equal(soldPrice.statusWithPrice, "Sold · Contact for Price");

    const enquiryProduct = {
      ...iphone18ProMaxMixedStock,
      id: "mac-mini",
      slug: "mac-mini",
      price: 0,
      priceOnRequest: true,
      stockQuantity: 3,
      variants: [],
    };
    const enquiryPrice = pricingMod.resolveStorefrontCardPrice(enquiryProduct);
    assert.equal(enquiryPrice.isEnquiry, true);
    assert.equal(enquiryPrice.isAvailable, false);
    assert.equal(enquiryPrice.priceText, "Contact for Price");

    // Homepage category lineup heroes (e.g. "iPhone" -> /iphone) must never falsely inherit an OOS single-product badge via legacy campaign.id.
    // The homepage is price-free, so no category starting price is computed either (see test-homepage-price-hiding.mjs).
    assert.match(homePageSrc, /resolveCampaignCategoryLineup/, "HomePage distinguishes category lineup heroes from single-product heroes");
    assert.doesNotMatch(homePageSrc, /resolveCategoryStartingPriceText/, "HomePage no longer computes a category starting price");

    console.log("Campaign banner, unified Master Trade-In, storefront pricing & customer service forms tests passed!");
  } finally {
    await rm(outdir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  testCampaignBannerTradeInAndServices().catch((err) => {
    console.error("Test failed:", err);
    process.exit(1);
  });
}
