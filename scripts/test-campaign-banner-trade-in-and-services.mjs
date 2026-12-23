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

    // Verify exact logical field ordering in SellTradePage
    const orderedNames = [
      'name="name"',
      'name="phone"',
      'name="email"',
      'name="deviceType"',
      'name="brand"',
      'name="model"',
      'name="storage"',
      'name="condition"',
      'name="issues"',
      'name="action"',
      'name="details"',
      "<ServicePhotoField",
    ];
    let lastPos = -1;
    for (const token of orderedNames) {
      const idx = sellTradeSrc.indexOf(token);
      assert.ok(idx > lastPos, `SellTradePage field ${token} must appear in logical sequence (found at ${idx}, prev ${lastPos})`);
      lastPos = idx;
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

    // Verify ALL form field `name="..."` across ALL 7 service pages satisfy Production submit_service_request RPC key constraints
    const rpcKeyRegex = /^[A-Za-z][A-Za-z0-9]{0,39}$/;
    const forbiddenKeyRegex = /(pin|password|cvv|cardnumber)/i;
    const allServicePages = [
      ["SellTradePage", sellTradeSrc],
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

    console.log("Campaign banner, unified Trade-In & customer service forms tests passed!");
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
