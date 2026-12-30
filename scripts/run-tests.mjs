import assert from "node:assert/strict";
import { access, mkdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { testMarketplace } from "./test-marketplace.mjs";
import { testStore } from "./test-store.mjs";
import { testOrderManagement } from "./test-order-management.mjs";
import { testArchiveAndDeleteNotifications } from "./test-archive-and-notifications.mjs";
import { testWordBreaksAndResponsive } from "./test-word-breaks-and-responsive.mjs";
import { testPromotionsSystem } from "./test-promotions-system.mjs";
import { testSimplifiedPromotionsAndBundles } from "./test-simplified-promotions-and-bundles.mjs";
import { testLivePublishingAndRealtimePromotions } from "./test-live-publishing-and-realtime-promotions.mjs";
import { testPs5PromotionAndPdpPolish } from "./test-ps5-promotion-and-pdp-polish.mjs";
import { testPromotionsEditorAndAdminText } from "./test-promotions-editor-and-admin-text.mjs";
import { testCompletePromotionsAdminAndTiers } from "./test-complete-promotions-admin-and-tiers.mjs";
import { testProductDraftAndPublishWorkflow } from "./test-product-draft-and-publish-workflow.mjs";
import { testOthersMarketplace } from "./test-others-marketplace.mjs";
import { testImageBackgroundMatching } from "./test-image-background-matching.mjs";
import { testLearnMoreAndColourSystem } from "./test-learn-more-and-colour-system.mjs";
import { testOrderTradeInSystem } from "./test-order-trade-in-system.mjs";
import { testOrderInventoryReservation } from "./test-order-inventory-reservation.mjs";
import { testShopModelSelection } from "./test-shop-model-selection.mjs";
import { testBuyGalleryPublishing } from "./test-buy-gallery-publishing.mjs";
import { testServiceRequestLifecycle } from "./test-service-request-lifecycle.mjs";
import { testUkUsedMarketplace } from "./test-uk-used-marketplace.mjs";
import { testAdminColourSimUpgrade } from "./test-admin-colour-sim-upgrade.mjs";
import { testUkUsedMediaAndAllIphoneSim } from "./test-uk-used-media-and-all-iphone-sim.mjs";
import { testIphoneAppleSimCompatibility } from "./test-iphone-apple-sim-compatibility.mjs";
import { testIphoneOutOfStockUi } from "./test-iphone-out-of-stock-ui.mjs";
import { testUkUsedSyncAndMediaDeletion } from "./test-uk-used-sync-and-media-deletion.mjs";
import { testCampaignBannerTradeInAndServices } from "./test-campaign-banner-trade-in-and-services.mjs";
import { testHomepagePriceHiding } from "./test-homepage-price-hiding.mjs";
import { testPhase1SecurityRemediation } from "./test-phase1-security-remediation.mjs";

const outdir = path.join(tmpdir(), `buyandsell-tests-${Date.now()}`);
const projectRoot = process.cwd();
await mkdir(outdir, { recursive: true });

const bundle = async (entry, outfile, platform = "node") => {
  await build({
    bundle: true,
    entryPoints: [entry],
    define: {
      "import.meta.env": "{}",
      "import.meta.env.DEV": "true",
      "import.meta.env.PROD": "false",
      "import.meta.env.VITE_SUPABASE_ANON_KEY": "\"\"",
      "import.meta.env.VITE_SUPABASE_PRODUCT_IMAGES_BUCKET": "\"product-images\"",
      "import.meta.env.VITE_SUPABASE_URL": "\"\"",
    },
    format: "esm",
    loader: { ".webp": "file", ".png": "file", ".jpg": "file", ".jpeg": "file", ".svg": "file" },
    outfile,
    platform,
  });
  return import(pathToFileURL(outfile).href);
};

try {
  const servicePayload = await bundle(path.join(projectRoot, "src/services/serviceRequestPayload.ts"), path.join(outdir, "serviceRequestPayload.mjs"));
  const installment = new FormData();
  installment.set("name", "  Ama  ");
  installment.set("phone", " 024 000 0000 ");
  installment.set("model", "iPhone 18 Pro");
  installment.set("planDuration", "8 weeks");
  installment.set("paymentFrequency", "Every 2 weeks");
  installment.set("depositPreference", "Discuss with team");
  installment.set("website", "");
  const payload = servicePayload.buildServiceRequestPayload(installment, "installment");
  assert.equal(payload.name, "Ama");
  assert.equal(payload.phone, "024 000 0000");
  assert.equal(payload.details.planDuration, "8 weeks");
  assert.equal(payload.details.paymentFrequency, "Every 2 weeks");
  assert.equal(payload.details.depositPreference, "Discuss with team");
  assert.equal(payload.details.website, undefined, "Honeypot never becomes customer detail");
  const signature = servicePayload.serviceRequestSignature(payload);
  installment.set("planDuration", "12 weeks");
  assert.notEqual(servicePayload.serviceRequestSignature(servicePayload.buildServiceRequestPayload(installment, "installment")), signature, "An edited request gets a new idempotency signature");
  const referral = new FormData();
  referral.set("yourName", "Kwame"); referral.set("yourPhone", "0240000000"); referral.set("friendName", "Kojo");
  assert.equal(servicePayload.buildServiceRequestPayload(referral, "referral").details.friendName, "Kojo");
  const serviceSql = await readFile(path.join(projectRoot, "supabase/migrations/024_service_requests.sql"), "utf8");
  assert.match(serviceSql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(serviceSql, /SECURITY DEFINER SET search_path = ''/);
  assert.match(serviceSql, /pg_advisory_xact_lock/);
  assert.match(serviceSql, /GRANT EXECUTE ON FUNCTION public\.submit_service_request/);
  const serviceFormSource = await readFile(path.join(projectRoot, "src/components/SuccessForm.tsx"), "utf8");
  assert.match(serviceFormSource, /await submitServiceRequest/);
  assert.doesNotMatch(serviceFormSource, /setTimeout\(/, "A timer cannot signal a successful submission");
  for (const [page, type] of Object.entries({ InstallmentPage: "installment", RepairsPage: "repair", SellTradePage: "trade-in", GiftCardsPage: "visa-card", DeviceRequestPage: "pre-order", ReferFriendPage: "referral", ContactPage: "contact" })) {
    const source = await readFile(path.join(projectRoot, `src/pages/${page}.tsx`), "utf8");
    assert.ok(source.includes(`serviceType="${type}"`) || (page === "SellTradePage" && source.includes('"trade-in"')), `${page} submits its service type`);
  }
  const cart = await bundle(path.join(projectRoot, "src/context/cartOperations.ts"), path.join(outdir, "cartOperations.mjs"));
  const buyJourney = await bundle(path.join(projectRoot, "src/context/BuyJourneyContext.tsx"), path.join(outdir, "buyJourney.mjs"));
  const whatsapp = await bundle(path.join(projectRoot, "src/utils/whatsapp.ts"), path.join(outdir, "whatsapp.mjs"));
  const orders = await bundle(path.join(projectRoot, "src/utils/orders.ts"), path.join(outdir, "orders.mjs"));
  const shopOrdering = await bundle(path.join(projectRoot, "src/utils/shopOrdering.ts"), path.join(outdir, "shopOrdering.mjs"));
  const latestIphone = await bundle(path.join(projectRoot, "src/utils/latestIphone.ts"), path.join(outdir, "latestIphone.mjs"));
  const latestMac = await bundle(path.join(projectRoot, "src/utils/latestMac.ts"), path.join(outdir, "latestMac.mjs"));
  const productPresentation = await bundle(path.join(projectRoot, "src/utils/productPresentation.ts"), path.join(outdir, "productPresentation.mjs"));
  const adminSecurity = await bundle(path.join(projectRoot, "src/admin/adminSecurity.ts"), path.join(outdir, "adminSecurity.mjs"));
  const adminAuthMessages = await bundle(path.join(projectRoot, "src/admin/adminAuthMessages.ts"), path.join(outdir, "adminAuthMessages.mjs"));
  const storefrontTaxonomy = await bundle(path.join(projectRoot, "src/catalog/storefrontTaxonomy.ts"), path.join(outdir, "storefrontTaxonomy.mjs"));
  const catalogueDiscovery = await bundle(path.join(projectRoot, "src/catalog/catalogueDiscovery.ts"), path.join(outdir, "catalogueDiscovery.mjs"));
  const productExperience = await bundle(path.join(projectRoot, "src/catalog/productExperience.ts"), path.join(outdir, "productExperience.mjs"));
  const productCatalog = await bundle(path.join(projectRoot, "src/catalog/productCatalog.ts"), path.join(outdir, "productCatalog.mjs"));
  const catalogContext = await bundle(path.join(projectRoot, "src/catalog/ProductCatalogContext.tsx"), path.join(outdir, "productCatalogContext.mjs"));
  const purchaseActions = await bundle(path.join(projectRoot, "src/catalog/productPurchaseAction.ts"), path.join(outdir, "productPurchaseAction.mjs"));
  const productPricing = await bundle(path.join(projectRoot, "src/utils/productPricing.ts"), path.join(outdir, "productPricing.mjs"));
  const presentSlugs = new Set(["iphone-18-pro", "iphone-duo", "airpods-pro-3"]);
  const existingHomepage = productCatalog.seedCatalog.filter((product) => presentSlugs.has(product.slug));
  const reconciledHomepage = catalogContext.reconcileCanonicalProducts(existingHomepage);
  assert.equal(reconciledHomepage.length, 8, "Missing homepage identities are available in Admin without duplicating existing records");
  for (const slug of ["apple-watch-series-12", "apple-watch-ultra-4", "ipad-air", "macbook-air", "mac-mini"]) {
    const placeholder = reconciledHomepage.find((product) => product.slug === slug);
    assert.ok(placeholder, `${slug} has an Admin-visible placeholder`);
    assert.equal(placeholder.price, 0, `${slug} has no invented price`);
    assert.equal(placeholder.stockQuantity, 0, `${slug} has no invented stock`);
    assert.deepEqual(placeholder.variants, [], `${slug} has no invented variants`);
    assert.equal(purchaseActions.getPublicPurchaseAction(placeholder), "enquire", `${slug} remains enquiry-only`);
  }
  const duoSeed = productCatalog.seedCatalog.find((product) => product.slug === "iphone-duo");
  assert.ok(duoSeed, "The canonical iPhone Duo seed must exist");
  const duoEnquiry = productCatalog.normalizeProduct({ ...duoSeed, price: 28000, priceOnRequest: true, stockQuantity: 5, stockStatus: "In Stock", available: true, storage: ["256GB", "512GB", "1TB"], variants: [] });
  assert.equal(duoEnquiry.variants.length, 0, "An empty published variant list must never be filled with seed variants");
  assert.equal(duoEnquiry.priceOnRequest, true, "Duo normalization must honor the published enquiry setting");
  assert.equal(purchaseActions.getPublicPurchaseAction(duoEnquiry), "view-pricing", "Legacy enquiry records retain their pricing-page route");
  const duoIncompleteBuy = {
    ...productCatalog.normalizeProduct({ ...duoEnquiry, tags: purchaseActions.withProductPurchaseAction(duoEnquiry.tags, "buy") }),
    priceOnRequest: true,
  };
  assert.match(purchaseActions.getBuyConfigurationError(duoIncompleteBuy), /confirmed price/, "Duo cannot publish Buy without a confirmed price");
  assert.equal(purchaseActions.getPublicPurchaseAction(duoIncompleteBuy), "view-pricing", "An incomplete Buy record never advertises a working Buy flow");
  const duoUnflagged = productCatalog.normalizeProduct({ ...duoEnquiry, priceOnRequest: false, tags: [] });
  assert.equal(purchaseActions.getBuyConfigurationError(duoUnflagged), null, "A stocked base-priced product does not require variant rows");
  assert.equal(purchaseActions.getPublicPurchaseAction(duoUnflagged), "buy", "A base-priced product can use its canonical Buy route");
  assert.equal(productPricing.resolveConfiguredPrice(duoUnflagged, { storage: "512GB" }).price, 28000, "Products without variants use their saved base price");
  const unpricedDatabaseProduct = productCatalog.normalizeProduct({
    ...duoSeed, price: 0, priceOnRequest: true, variants: [], stockQuantity: 0,
    stockStatus: "Out of Stock", available: true,
  }, false);
  assert.equal(unpricedDatabaseProduct.price, 0, "Database-backed products never inherit seed prices");
  assert.equal(unpricedDatabaseProduct.variants.length, 0, "Database-backed products never inherit seed variants");
  assert.equal(productCatalog.createEmptyProduct([]).stockQuantity, 0, "New Admin products default to zero stock");
  const duoVariants = duoIncompleteBuy.storage.map((storage, position) => ({
    id: `qa-duo-${position}`, productId: duoIncompleteBuy.id, title: storage, storage,
    condition: "Brand New", price: 28000 + position * 1000, stockStatus: "In Stock",
    stockQuantity: 2, available: true, position,
  }));
  const duoBuy = productCatalog.normalizeProduct({ ...duoIncompleteBuy, priceOnRequest: false, variants: duoVariants });
  assert.equal(purchaseActions.getBuyConfigurationError(duoBuy), null, "Complete priced variants permit Buy");
  assert.equal(purchaseActions.getPublicPurchaseAction(duoBuy), "buy", "Published Buy resolves to Buy");
  const distinctPrices = productCatalog.normalizeProduct({ ...duoBuy, price: 27000, variants: duoVariants }, false);
  assert.equal(distinctPrices.price, 27000, "Database-backed base prices are not rewritten from variant prices");
  assert.equal(productPricing.resolveConfiguredPrice(distinctPrices, { storage: "256GB" }).price, 28000, "A selected variant keeps its own published price");
  assert.equal(productPricing.getCardPriceDisplay(distinctPrices).current, "From GH₵ 28,000", "Store cards use the lowest configured variant price");
  const invalidVariant = { ...duoVariants[0], price: 0 };
  assert.match(purchaseActions.getBuyConfigurationError({ ...duoBuy, variants: [invalidVariant, ...duoVariants.slice(1)] }), /Variant.*needs a price/, "Active unpriced variants name the missing field");
  const unstockedVariant = { ...duoVariants[0], stockQuantity: 0, stockStatus: "Out of Stock" };
  assert.match(purchaseActions.getBuyConfigurationError({ ...duoBuy, variants: [unstockedVariant] }), /Variant.*Stock Quantity/, "An existing unstocked variant names the field blocking Buy");
  const unavailableVariantSelection = productPricing.resolveConfiguredPrice(
    { ...duoBuy, stockQuantity: 5, variants: [unstockedVariant, ...duoVariants.slice(1)] },
    { storage: unstockedVariant.storage, variantId: unstockedVariant.id }
  );
  assert.equal(unavailableVariantSelection.purchasable, false, "A zero-stock selected variant cannot be purchased while its parent has stock");
  assert.equal(unavailableVariantSelection.effectiveStock, 0, "A zero-stock selected variant keeps an authoritative zero quantity");
  const productDetailsSource = await readFile(path.join(projectRoot, "src/pages/ProductDetailsPage.tsx"), "utf8");
  assert.match(productDetailsSource, /const stockQuantity = Math\.max\(0, configured\.effectiveStock\);/, "Product detail availability uses the selected configuration's stock");
  assert.doesNotMatch(productDetailsSource, /configured\.effectiveStock\s*\|\|\s*product\??\.stockQuantity/, "Parent stock never replaces an explicit zero for a selected variant");
  const duoPricing = { ...duoBuy, tags: purchaseActions.withProductPurchaseAction(duoBuy.tags, "view-pricing") };
  assert.equal(purchaseActions.getPublicPurchaseAction(duoPricing), "view-pricing", "Published View Pricing resolves to the canonical page");
  const duoWhatsApp = { ...duoPricing, priceOnRequest: true, tags: purchaseActions.withProductPurchaseAction(duoPricing.tags, "enquire") };
  assert.equal(purchaseActions.getPublicPurchaseAction(duoWhatsApp), "enquire", "Published enquiry action remains explicit");
  const editorialStories = await bundle(path.join(projectRoot, "src/catalog/editorialStories.ts"), path.join(outdir, "editorialStories.mjs"));
  const minimalEditorial = await bundle(path.join(projectRoot, "src/catalog/minimalEditorialSections.ts"), path.join(outdir, "minimalEditorialSections.mjs"));
  const learnMoreRepository = await bundle(path.join(projectRoot, "src/cms/learnMoreRepository.ts"), path.join(outdir, "learnMoreRepository.mjs"), "browser");
  const learnMoreMedia = await bundle(path.join(projectRoot, "src/cms/learnMoreMedia.ts"), path.join(outdir, "learnMoreMedia.mjs"));
  const eligibleLearnMore = learnMoreRepository.getEligibleLearnMoreProducts();
  const eligibleSlugs = eligibleLearnMore.map((content) => content.story.slug);
  assert.equal(eligibleSlugs.length, new Set(eligibleSlugs).size, "Learn More editor must not show duplicate CMS records");
  const expectedLearnMoreSlugs = [
    ...Object.keys(editorialStories.editorialStories),
    ...productExperience.productStories.filter((story) => !editorialStories.editorialStories[story.slug]).map((story) => story.slug),
    "mac-studio",
  ];
  assert.ok(expectedLearnMoreSlugs.every((slug) => eligibleSlugs.includes(slug)), "Learn More editor must retain every registered public story");
  assert.ok(eligibleSlugs.includes("mac-studio") && eligibleSlugs.includes("charging-and-power"), "Dedicated Learn More templates must be eligible");
  assert.ok(eligibleLearnMore.every((content) => learnMoreRepository.getLearnMorePublicPath(content).startsWith("/")), "Every eligible CMS record needs a public route");
  assert.equal(learnMoreRepository.getLearnMorePublicPath(eligibleLearnMore.find((content) => content.story.slug === "mac-mini")), "/mac-mini");
  assert.equal(learnMoreRepository.getLearnMorePublicPath(eligibleLearnMore.find((content) => content.story.slug === "mac-studio")), "/mac-studio");
  const originalWatch = structuredClone(eligibleLearnMore.find((content) => content.story.slug === "apple-watch-ultra-4"));
  const originalIphone = structuredClone(eligibleLearnMore.find((content) => content.story.slug === "iphone-18-pro"));
  const heroUpdated = learnMoreMedia.replaceLearnMoreMedia(originalWatch, { field: "heroImage" }, "/assets/owner-selected.webp");
  assert.equal(heroUpdated.story.hero.src, "/assets/owner-selected.webp");
  assert.equal(heroUpdated.story.hero.cmsAssetOverride, true);
  assert.deepEqual({ ...heroUpdated.story.hero, src: originalWatch.story.hero.src, cmsAssetOverride: undefined },
    { ...originalWatch.story.hero, cmsAssetOverride: undefined }, "Replacing a hero must preserve its fit, position and other settings");
  assert.equal(learnMoreRepository.refreshBundledStoryAssets(heroUpdated.story, originalWatch.story).hero.src,
    "/assets/owner-selected.webp", "Publishing must not undo an explicitly selected bundled hero image");
  assert.equal(originalWatch.story.hero.src, eligibleLearnMore.find((content) => content.story.slug === "apple-watch-ultra-4").story.hero.src);
  assert.equal(originalIphone.story.slug, "iphone-18-pro", "Another product stays independent");
  const mediaPage = structuredClone(originalWatch);
  mediaPage.sections = [
    { id: "showcase", type: "full-bleed", enabled: true, placement: "end", eyebrow: "", title: "", body: "", image: "/old.webp", fit: "cover", position: "75% 25%", layout: "stacked" },
    { id: "gallery", type: "gallery", enabled: true, placement: "end", eyebrow: "", title: "", body: "", image: "/legacy.webp", images: ["/one.webp", "/two.webp"], layout: "grid-2" },
    { id: "cards", type: "feature-cards", enabled: true, placement: "end", eyebrow: "", title: "", body: "", items: [{ label: "Detail", value: "", image: "/card.webp" }] },
  ];
  const showcaseUpdated = learnMoreMedia.replaceLearnMoreMedia(mediaPage, { sectionId: "showcase", field: "image" }, "/new.webp", 16 / 9);
  assert.deepEqual(showcaseUpdated.sections.map((section) => section.id), ["showcase", "gallery", "cards"], "Replacement must preserve section order");
  assert.equal(showcaseUpdated.sections[0].frameAspectRatio, 16 / 9, "Replacement must retain the original image frame");
  assert.equal(showcaseUpdated.sections[0].fit, "cover");
  assert.equal(showcaseUpdated.sections[0].position, "75% 25%");
  assert.equal(showcaseUpdated.sections[0].layout, "stacked");
  const galleryUpdated = learnMoreMedia.replaceLearnMoreMedia(mediaPage, { sectionId: "gallery", field: "image", galleryIndex: 0 }, "/gallery-new.webp");
  assert.deepEqual(galleryUpdated.sections[1].images, ["/gallery-new.webp", "/two.webp"]);
  assert.equal(galleryUpdated.sections[1].image, "/legacy.webp", "Gallery replacement must not change its separate section image");
  const cardUpdated = learnMoreMedia.replaceLearnMoreMedia(mediaPage, { sectionId: "cards", field: "image", itemIndex: 0 }, "/card-new.webp");
  assert.equal(cardUpdated.sections[2].items[0].image, "/card-new.webp");
  assert.equal(mediaPage.sections[0].image, "/old.webp", "Media edits must not mutate the original or another product");
  for (const story of Object.values(editorialStories.editorialStories)) {
    const sections = minimalEditorial.defaultEditorialShowcases(story);
    assert.ok(sections.length <= 2, `${story.slug} has too many default showcases`);
    assert.equal(new Set(sections.map((section) => section.image)).size, sections.length);
    assert.ok(sections.every((section) => section.enabled && section.alt && section.image));
    if (story.cinematicVideo?.src.startsWith("/videos/")) {
      await access(path.join(projectRoot, "public", story.cinematicVideo.src));
    }
  }
  const iphoneEducation = await bundle(path.join(projectRoot, "src/data/iphone18ProEducation.ts"), path.join(outdir, "iphone18ProEducation.mjs"));
  const macStudio = await bundle(path.join(projectRoot, "src/data/macStudioStory.ts"), path.join(outdir, "macStudioStory.mjs"));
  const marketplace = await bundle(path.join(projectRoot, "src/catalog/marketplaceCatalogue.ts"), path.join(outdir, "marketplace.mjs"));
  const productEditor = await bundle(path.join(projectRoot, "src/pages/admin/AdminProductManager.tsx"), path.join(outdir, "productEditor.mjs"));
  for (const slug of ["apple-watch-series-12", "apple-watch-ultra-4", "ipad-air", "macbook-air", "mac-mini"]) {
    const placeholder = reconciledHomepage.find((product) => product.slug === slug);
    const form = productEditor.productToForm(placeholder);
    const confirmed = productEditor.formToProduct({ ...form, price: "1", stockQuantity: "1", stockStatus: "In Stock", purchaseAction: "buy" }, reconciledHomepage);
    assert.equal(confirmed.price, 1, `${slug} keeps an explicitly entered base price`);
    assert.equal(confirmed.stockQuantity, 1, `${slug} keeps an explicitly entered stock quantity`);
    assert.equal(purchaseActions.getBuyConfigurationError(confirmed), null, `${slug} can use Buy after real price and stock are entered`);
    for (const action of ["view-pricing", "enquire"]) {
      const changed = productEditor.formToProduct({ ...form, purchaseAction: action }, reconciledHomepage);
      assert.equal(purchaseActions.getProductPurchaseAction(changed), action, `${slug} keeps the selected ${action} action`);
    }
  }
  const repository = await bundle(path.join(projectRoot, "src/catalog/supabaseProductRepository.ts"), path.join(outdir, "repository.mjs"));
  await testBuyGalleryPublishing(projectRoot, outdir, productEditor, repository);
  const pricedRoundTrip = repository.rowToProduct({
    ...repository.productToRow(distinctPrices),
    product_variants: duoVariants.map(repository.variantToRow),
  });
  assert.equal(pricedRoundTrip.price, 27000, "Supabase mapping preserves the Admin-entered base price");
  assert.equal(pricedRoundTrip.variants[0].price, 28000, "Supabase mapping preserves the first variant price independently");
  assert.equal(repository.rowToVariant({ stock_quantity: null, available: false }).stockQuantity, 0, "A missing variant quantity never becomes assumed stock");
  const productImages = await bundle(path.join(projectRoot, "src/utils/productImages.ts"), path.join(outdir, "productImages.mjs"));
  for (const slug of ["apple-watch-series-12", "apple-watch-ultra-4", "ipad-air", "macbook-air", "mac-mini"]) {
    const placeholder = reconciledHomepage.find((product) => product.slug === slug);
    assert.equal(productImages.isProductImageEligible(placeholder), true, `${slug} has an approved image for an Admin-published listing`);
  }
  const storePresentation = await bundle(path.join(projectRoot, "src/utils/storePresentation.ts"), path.join(outdir, "storePresentation.mjs"));
  const adminOrderNotifications = await bundle(path.join(projectRoot, "src/admin/adminOrderNotificationState.ts"), path.join(outdir, "adminOrderNotifications.mjs"));

  const product = {
    id: "iphone-15-pro-max",
    name: "iPhone 15 Pro Max",
    slug: "iphone-15-pro-max",
    category: "iPhones",
    brand: "Apple",
    model: "iPhone 15 Pro Max",
    price: 14500,
    storage: ["256GB", "512GB"],
    condition: "UK Used",
    colors: ["Natural Titanium", "Black Titanium"],
    stockStatus: "In stock",
    stockQuantity: 2,
    imageTone: "",
    description: "",
    specs: [],
    box: [],
    images: [{ src: "https://catalogue.example/storage/v1/object/public/product-images/store/real-phone.webp", alt: "Owner photo" }],
  };
  const soldOut = { ...product, id: "sold-out", stockStatus: "Sold Out", stockQuantity: 0 };

  let items = cart.addCartItem([], product, "256GB", "Natural Titanium");
  assert.equal(items.length, 1, "Add to Cart creates a cart item");
  assert.equal(items[0].quantity, 1, "New cart item starts at quantity 1");

  const customerDraft = {
    fullName: "Ama Mensah", whatsapp: "0240000000", fulfilmentType: "delivery",
    region: "Greater Accra", city: "Accra", deliveryAddress: "Dome", additionalNote: "Call on arrival",
  };
  assert.deepEqual(buyJourney.validateCustomerDraft(customerDraft, 2), {}, "Buy-page customer and quantity details validate together");
  assert.ok(buyJourney.validateCustomerDraft({ ...customerDraft, deliveryAddress: "" }, 2).deliveryAddress,
    "Delivery requires an address before Add to Bag");
  assert.ok(buyJourney.validateCustomerDraft({ ...customerDraft, whatsapp: "bad" }, 2).whatsapp,
    "A valid WhatsApp number is required before Add to Bag");
  const configuredItem = cart.addCartItem([], product, "256GB", "Natural Titanium", 1, undefined, undefined,
    { memory: "8GB", tradeIn: "No" });
  const editedItems = cart.replaceCartItem(configuredItem, cart.cartItemKey(configuredItem[0]), product,
    "512GB", "Black Titanium", 2, undefined, undefined, { memory: "16GB", tradeIn: "No" });
  assert.equal(editedItems.length, 1, "Editing replaces the existing bag line rather than adding another");
  assert.equal(editedItems[0].storage, "512GB", "Editing preserves the changed storage");
  assert.equal(editedItems[0].options.memory, "16GB", "Editing preserves extra product specifications");
  assert.equal(editedItems[0].quantity, 2, "Editing preserves quantity");

  items = cart.addCartItem(items, product, "256GB", "Natural Titanium");
  assert.equal(items.length, 1, "Adding same variant does not duplicate item");
  assert.equal(items[0].quantity, 2, "Adding same variant increases quantity");

  items = cart.addCartItem(items, product, "512GB", "Black Titanium");
  assert.equal(items.length, 2, "Different variants remain separate cart items");

  items = cart.updateCartQuantity(items, product.id, "256GB", "Natural Titanium", 0);
  assert.equal(items.find((item) => item.storage === "256GB").quantity, 1, "Quantity is clamped to 1");

  items = cart.updateCartQuantity(items, product.id, "256GB", "Natural Titanium", Number.NaN);
  assert.equal(items.find((item) => item.storage === "256GB").quantity, 1, "Invalid quantity is recovered to 1");

  items = cart.removeCartItem(items, product.id, "512GB", "Black Titanium");
  assert.equal(items.length, 1, "Remove item deletes the selected variant");

  const unchanged = cart.addCartItem(items, soldOut, "256GB", "Natural Titanium");
  assert.equal(unchanged.length, items.length, "Sold-out products cannot be added");

  const enquiryOnly = { ...product, id: "enquiry-only", price: 0, priceOnRequest: true };
  assert.equal(cart.addCartItem(items, enquiryOnly).length, items.length, "Contact-for-price products cannot be added");
  const hidden = { ...product, id: "hidden", available: false };
  assert.equal(cart.addCartItem(items, hidden).length, items.length, "Hidden products cannot be added");
  const archived = { ...product, id: "archived", archived: true };
  assert.equal(cart.addCartItem(items, archived).length, items.length, "Archived products cannot be added");
  const zeroStock = { ...product, id: "zero-stock", stockQuantity: 0, stockStatus: "In Stock" };
  assert.equal(cart.addCartItem(items, zeroStock).length, items.length, "Zero-quantity products cannot be added");
  const overstockedVariant = { id: "variant-stock-10", productId: product.id, price: product.price, stockQuantity: 10, stockStatus: "In Stock", available: true };
  const productWithOverstockedVariant = { ...product, variants: [overstockedVariant] };
  const cappedItems = cart.addCartItem([], productWithOverstockedVariant, "256GB", "Natural Titanium", 5, overstockedVariant);
  assert.equal(cappedItems[0].quantity, 2, "Product stock caps a variant with a higher recorded quantity");
  assert.equal(cart.updateCartQuantity(cappedItems, product.id, "256GB", "Natural Titanium", 9, overstockedVariant.id)[0].quantity, 2,
    "Bag quantity updates respect the lower product stock limit");

  const normalized = cart.normalizeCartItems([{ nope: true }, { ...items[0], quantity: 3.7 }]);
  assert.equal(normalized.length, 1, "Invalid stored cart data is discarded");
  assert.equal(normalized[0].quantity, 3, "Stored quantities are normalized");

  const productUrl = whatsapp.productWhatsAppUrl(product, "256GB", "Natural Titanium", "https://example.com/product");
  assert.ok(productUrl.startsWith("https://wa.me/233551975451?text="), "Product WhatsApp link uses primary number");
  assert.ok(decodeURIComponent(productUrl).includes("iPhone 15 Pro Max"), "Product WhatsApp link includes product name");
  assert.ok(decodeURIComponent(productUrl).includes("Natural Titanium"), "Product WhatsApp link keeps the selected finish");

  const order = orders.buildOrderRequestPayload(items, {
    fullName: "Test Customer",
    phone: "0240000000",
    fulfilmentType: "delivery",
    deliveryLocation: "Accra",
    preferredPaymentMethod: "Mobile Money",
    additionalNote: "Please confirm today.",
  }, "BSGH-TEST-0001");
  assert.equal(order.referenceNumber, "BSGH-TEST-0001", "Order request keeps generated reference");
  assert.equal(order.status, "Pending", "Order request starts in Pending status");
  assert.equal(order.total, 14500, "Order request total is calculated from cart items");
  assert.equal(order.items[0].colour, "Natural Titanium", "Order request keeps the selected finish");
  const submission = orders.buildOrderSubmissionInput(items, order.customer, "test-submission");
  assert.equal(submission.items[0].selectedColour, "Natural Titanium", "Supabase submission keeps the selected finish");

  const orderRequestUrl = whatsapp.orderRequestWhatsAppUrl(order);
  assert.ok(!decodeURIComponent(orderRequestUrl).includes("Payment preference:"), "WhatsApp handoff does not invent a customer payment choice");
  assert.ok(decodeURIComponent(orderRequestUrl).includes("No payment has been collected"), "WhatsApp handoff states that no payment was collected");
  const unsavedOrder = await orders.submitOrderRequest(
    orders.buildOrderRequestPayload(configuredItem, buyJourney.customerDraftToOrderDetails(customerDraft)),
    orders.buildOrderSubmissionInput(configuredItem, buyJourney.customerDraftToOrderDetails(customerDraft), "local-test-token"),
  );
  assert.equal(unsavedOrder.status, "failed", "An unavailable order backend cannot produce a fake saved reference");
  const decodedOrderRequest = decodeURIComponent(orderRequestUrl);
  assert.ok(orderRequestUrl.startsWith("https://wa.me/233551975451?text="), "Order request WhatsApp link uses primary number");
  assert.ok(decodedOrderRequest.includes("Reference: BSGH-TEST-0001"), "Order request WhatsApp link includes reference");
  assert.ok(decodedOrderRequest.includes("Order total: GHS 14,500"), "Order request WhatsApp link includes total");
  assert.ok(decodedOrderRequest.includes("Natural Titanium"), "Order request WhatsApp handoff keeps the selected finish");

  const mixedProducts = [
    { ...product, id: "iphone", slug: "iphone", category: "iPhones", createdAt: "2026-01-06" },
    { ...product, id: "iphone-2", slug: "iphone-2", category: "iPhones", createdAt: "2026-01-05" },
    { ...product, id: "macbook", slug: "macbook", category: "MacBooks", createdAt: "2026-01-04" },
    { ...product, id: "airpods", slug: "airpods", category: "AirPods", createdAt: "2026-01-03" },
    { ...product, id: "ipad", slug: "ipad", category: "iPads", createdAt: "2026-01-02" },
  ];
  const firstMix = shopOrdering.mixProductsDeterministically(mixedProducts);
  const secondMix = shopOrdering.mixProductsDeterministically(mixedProducts);
  assert.deepEqual(firstMix.map((item) => item.id), secondMix.map((item) => item.id), "Recommended ordering is stable");
  assert.deepEqual(firstMix.slice(0, 4).map((item) => item.category), ["iPhones", "iPads", "MacBooks", "AirPods"], "Recommended ordering interleaves categories");

  const iphoneCatalogue = [
    { ...product, id: "iphone-17-pro-max", slug: "iphone-17-pro-max", name: "iPhone 17 Pro Max", model: "iPhone 17 Pro Max", generation: "iPhone 17", category: "iPhones", condition: "To Confirm", images: [{ src: "iphone-17-pro-max.webp", alt: "iPhone 17 Pro Max" }] },
    { ...product, id: "iphone-17", slug: "iphone-17", name: "iPhone 17", model: "iPhone 17", generation: "iPhone 17", category: "iPhones", condition: "To Confirm", images: [{ src: "iphone-17.webp", alt: "iPhone 17" }] },
    { ...product, id: "iphone-18", slug: "iphone-18", name: "iPhone 18", model: "iPhone 18", generation: "iPhone 18", category: "iPhones", condition: "To Confirm", images: [{ src: "iphone-18.webp", alt: "iPhone 18" }] },
    { ...product, id: "iphone-18-pro", slug: "iphone-18-pro", name: "iPhone 18 Pro", model: "iPhone 18 Pro", generation: "iPhone 18", category: "iPhones", condition: "To Confirm", images: [{ src: "iphone-18-pro.webp", alt: "iPhone 18 Pro" }] },
    { ...product, id: "iphone-18-pro-max", slug: "iphone-18-pro-max", name: "iPhone 18 Pro Max", model: "iPhone 18 Pro Max", generation: "iPhone 18", category: "iPhones", condition: "To Confirm", images: [{ src: "iphone-18-pro-max.webp", alt: "iPhone 18 Pro Max" }] },
  ];
  const newestIphone = latestIphone.getLatestIphoneLineup(iphoneCatalogue, "safe-fallback.webp");
  assert.equal(newestIphone.generationLabel, "iPhone 18", "Latest iPhone logic selects the newest numeric generation");
  assert.equal(newestIphone.featuredName, "iPhone 18 Pro Max", "Latest iPhone logic selects the strongest verified variant");
  assert.deepEqual(newestIphone.variants.map((item) => item.name), ["iPhone 18 Pro Max", "iPhone 18 Pro", "iPhone 18"], "Latest iPhone lineup excludes older generations and ranks variants");
  assert.equal(newestIphone.image, "iphone-18-pro-max.webp", "Latest iPhone image follows the selected generation");
  assert.equal(newestIphone.learnMoreTo, "/shop?category=Phones&brand=Apple&generation=iPhone%2018", "Latest iPhone CTA follows the selected generation");

  const macCatalogue = [
    { ...product, id: "air-m5-13", slug: "macbook-air-13-m5", name: "MacBook Air 13-inch (M5)", model: "MacBook Air 13-inch (M5)", generation: "M5", category: "MacBooks", subcategory: "MacBook Air", condition: "To Confirm", images: [{ src: "air-m5-13.webp", alt: "MacBook Air 13-inch M5" }] },
    { ...product, id: "air-m5-15", slug: "macbook-air-15-m5", name: "MacBook Air 15-inch (M5)", model: "MacBook Air 15-inch (M5)", generation: "M5", category: "MacBooks", subcategory: "MacBook Air", condition: "To Confirm", images: [{ src: "air-m5-15.webp", alt: "MacBook Air 15-inch M5" }] },
    { ...product, id: "air-m6-13", slug: "macbook-air-13-m6", name: "MacBook Air 13-inch (M6)", model: "MacBook Air 13-inch (M6)", generation: "M6", category: "MacBooks", subcategory: "MacBook Air", condition: "To Confirm", images: [{ src: "air-m6-13.webp", alt: "MacBook Air 13-inch M6" }] },
    { ...product, id: "pro-m5-14", slug: "macbook-pro-14-m5", name: "MacBook Pro 14-inch (M5)", model: "MacBook Pro 14-inch (M5)", generation: "M5", category: "MacBooks", subcategory: "MacBook Pro", condition: "To Confirm", images: [{ src: "pro-m5-14.webp", alt: "MacBook Pro 14-inch M5" }] },
    { ...product, id: "pro-m5-16", slug: "macbook-pro-16-m5-pro-max", name: "MacBook Pro 16-inch (M5 Pro / M5 Max)", model: "MacBook Pro 16-inch (M5 Pro / M5 Max)", generation: "M5", category: "MacBooks", subcategory: "MacBook Pro", condition: "To Confirm", images: [{ src: "pro-m5-16.webp", alt: "MacBook Pro 16-inch M5 Pro and M5 Max" }] },
  ];
  const newestAir = latestMac.getLatestMacLaunch(macCatalogue, "MacBook Air");
  const newestPro = latestMac.getLatestMacLaunch(macCatalogue, "MacBook Pro");
  assert.equal(newestAir.generation, "M6", "Mac launch logic automatically selects a future numeric generation");
  assert.equal(newestAir.featuredProduct.name, "MacBook Air 13-inch (M6)", "Mac launch imagery stays within the selected generation");
  assert.equal(newestAir.preorderTo, "/pre-order?category=MacBooks&model=MacBook%20Air%2013-inch%20(M6)", "Mac pre-order CTA passes the selected model");
  assert.equal(newestPro.generation, "M5", "MacBook Pro launch selects the newest supported generation");
  assert.equal(newestPro.featuredProduct.name, "MacBook Pro 16-inch (M5 Pro / M5 Max)", "MacBook Pro launch prioritizes the strongest legitimate variant");
  assert.deepEqual(productPresentation.getMacbookGenerationOptions(macCatalogue), ["M6", "M5"], "Mac generation filters derive future generations from the catalogue");

  assert.equal(adminSecurity.normalizeTotpCode("12a 34-56"), "123456", "TOTP input keeps six digits only");
  assert.equal(adminSecurity.isValidTotpCode("123456"), true, "Six-digit TOTP code is accepted");
  assert.equal(adminSecurity.isValidTotpCode("12345"), false, "Short TOTP code is rejected");
  assert.ok(adminSecurity.passwordStrengthError("short"), "Weak password is rejected");
  assert.equal(adminSecurity.passwordStrengthError("Strong-Admin-Password-2026"), "", "Strong password is accepted");
  assert.equal(adminSecurity.safeAdminRedirect("https://evil.example"), "/admin", "External admin redirect is rejected");
  assert.equal(adminSecurity.safeAdminRedirect("/admin/orders"), "/admin/orders", "Internal admin redirect is accepted");
  assert.equal(adminSecurity.safeAdminRedirect("/admin/reset-password"), "/admin/reset-password", "MFA can return to password recovery");
  assert.equal(adminSecurity.loginBackoffMs(2), 0, "First login failures do not create a lockout");
  assert.equal(adminSecurity.loginBackoffMs(8), 60000, "Login backoff is capped at one minute");
  assert.equal(adminAuthMessages.getAdminSignInErrorMessage({ code: "invalid_credentials", status: 400 }), "Incorrect email or password.", "Invalid credentials receive an accurate message");
  assert.equal(adminAuthMessages.getAdminSessionFailureMessage("unauthorized"), "This account does not have admin access.", "Authenticated unauthorized users receive an authorization message");
  assert.equal(adminAuthMessages.getAdminSessionFailureMessage("verification"), "Unable to verify admin access right now. Try again.", "Verification failures do not masquerade as credential errors");

  const brandProducts = [{ brand: "Google" }, { brand: "Samsung" }, { brand: "Tecno" }, { brand: "Google" }];
  const brandOptions = storefrontTaxonomy.getBrandOptions(brandProducts);
  assert.ok(brandOptions.includes("Google") && brandOptions.includes("Tecno"), "Brand filters derive additional brands from catalogue data");
  assert.equal(brandOptions.filter((brand) => brand === "Samsung").length, 1, "Preferred and catalogue brand options are deduplicated");
  assert.equal(storefrontTaxonomy.getBrandFilterValue("  Google  "), "Google", "Arbitrary catalogue brand URLs are accepted safely");

  const discoveryProducts = [
    { ...product, id: "apple-phone", brand: "Apple", category: "iPhones", subcategory: "" },
    { ...product, id: "samsung-phone", brand: "Samsung", category: "Phones & Tablets", subcategory: "Mobile Phones", specifications: ["RAM: 12GB", "Dual SIM"] },
    { ...product, id: "google-phone", brand: "Google", category: "Phones & Tablets", subcategory: "Mobile Phones" },
    { ...product, id: "tecno-phone", brand: "Tecno", category: "Phones & Tablets", subcategory: "Mobile Phones" },
    { ...product, id: "samsung-tablet", brand: "Samsung", category: "Phones & Tablets", subcategory: "Tablets" },
    { ...product, id: "watch", brand: "Garmin", category: "Phones & Tablets", subcategory: "Smart Watches" },
    { ...product, id: "case", brand: "Spigen", category: "Phones & Tablets", subcategory: "Accessories for Phones & Tablets" },
    { ...product, id: "macbook-electronics", brand: "Apple", category: "MacBooks", subcategory: "MacBook Air" },
    { ...product, id: "dell-laptop", brand: "Dell", category: "Electronics", subcategory: "Laptops & Computers" },
    { ...product, id: "television", brand: "LG", category: "Electronics", subcategory: "TV & Video Equipment" },
    { ...product, id: "console", brand: "Sony", category: "Electronics", subcategory: "Video Game Consoles" },
    { ...product, id: "speaker", brand: "JBL", category: "Electronics", subcategory: "Audio & Music Equipment" },
  ];
  assert.deepEqual(catalogueDiscovery.getPrimaryMobilePhoneBrands(discoveryProducts), ["Google", "Samsung", "Tecno"], "Primary phone brands come only from explicit marketplace listings");
  assert.deepEqual(catalogueDiscovery.getOtherMobilePhoneBrands(discoveryProducts), [], "Others never duplicates visible brands");
  assert.deepEqual(catalogueDiscovery.getMobilePhoneProducts(discoveryProducts, "Tecno").map((item) => item.id), ["tecno-phone"], "Selecting an Other brand returns only that brand's real products");
  assert.equal(catalogueDiscovery.getMobilePhoneProducts(discoveryProducts).some((item) => item.brand === "Apple"), false, "Store Apple products stay out of Phones & Tablets");
  assert.deepEqual(catalogueDiscovery.getPhoneTabletProducts(discoveryProducts, "tablets").map((item) => item.id), ["samsung-tablet"], "Phones & Tablets supports non-Apple tablet inventory");
  assert.deepEqual(catalogueDiscovery.getPhoneTabletProducts(discoveryProducts, "smart-watches").map((item) => item.id), ["watch"], "Smart Watches uses the marketplace taxonomy");
  assert.deepEqual(catalogueDiscovery.getPhoneTabletProducts(discoveryProducts, "phone-tablet-accessories").map((item) => item.id), ["case"], "Phone and tablet accessories share the requested category");
  assert.equal(catalogueDiscovery.getElectronicsProducts(discoveryProducts, "laptops-computers").length, 1, "Explicit marketplace computers map to Electronics");
  assert.equal(catalogueDiscovery.getElectronicsProducts(discoveryProducts).some((item) => item.brand === "Apple"), false, "Electronics excludes all Apple catalogue products");
  assert.equal(catalogueDiscovery.getElectronicsProducts(discoveryProducts, "tv-video-equipment").length, 1, "TV products map through the Electronics subcategory");
  assert.equal(catalogueDiscovery.getElectronicsProducts(discoveryProducts, "video-game-consoles").length, 1, "Explicit console listings map to Video Game Consoles");
  assert.equal(catalogueDiscovery.getElectronicsProducts(discoveryProducts, "audio-music-equipment").length, 1, "Explicit audio listings map to Audio & Music Equipment");
  assert.equal(catalogueDiscovery.getProductRam(discoveryProducts[1]), "12GB", "RAM remains compatible with the existing specifications field");
  assert.deepEqual(catalogueDiscovery.withProductRam(["RAM: 8GB", "Dual SIM"], "16GB"), ["RAM: 16GB", "Dual SIM"], "Admin RAM updates replace only the RAM specification");
  testMarketplace({ product, productEditor, repository, catalogueDiscovery, marketplace, productImages, storefrontTaxonomy, productPresentation });
  testStore({ presentation: storePresentation, product, productEditor, repository, catalogueDiscovery, productImages,
    shopSource: await readFile(path.join(projectRoot, "src/pages/ShopPage.tsx"), "utf8"),
    cardSource: await readFile(path.join(projectRoot, "src/components/StoreProductCard.tsx"), "utf8"),
  });
  await testOrderManagement(projectRoot);
  await testArchiveAndDeleteNotifications(projectRoot);

  const notificationStorageData = new Map();
  const notificationStorage = {
    getItem: (key) => notificationStorageData.get(key) ?? null,
    setItem: (key, value) => notificationStorageData.set(key, value),
  };
  assert.equal(adminOrderNotifications.getOrderSoundPreference(notificationStorage), true, "Order sounds default to enabled");
  adminOrderNotifications.saveOrderSoundPreference(notificationStorage, false);
  assert.equal(adminOrderNotifications.getOrderSoundPreference(notificationStorage), false, "Order sound preference persists locally");
  adminOrderNotifications.saveUnreadOrderIds(notificationStorage, "admin-1", ["order-1", "order-1", "order-2"]);
  assert.deepEqual(adminOrderNotifications.readUnreadOrderIds(notificationStorage, "admin-1"), ["order-1", "order-2"], "Unread order IDs are deduplicated without storing customer data");
  const seenOrderIds = new Set(["order-1"]);
  const unseenOrders = adminOrderNotifications.collectUnseenOrders([
    { id: "order-1", referenceNumber: "BSG-1", customerName: "Existing", createdAt: "2026-01-01" },
    { id: "order-2", referenceNumber: "BSG-2", customerName: "New", createdAt: "2026-01-02" },
    { id: "order-2", referenceNumber: "BSG-2", customerName: "New", createdAt: "2026-01-02" },
  ], seenOrderIds);
  assert.deepEqual(unseenOrders.map((order) => order.id), ["order-2"], "Each genuinely new order produces one notification");

  const productManagerSource = await readFile(path.join(projectRoot, "src/pages/admin/AdminProductManager.tsx"), "utf8");
  assert.match(productManagerSource, /useLayoutEffect[\s\S]*scrollIntoView\(\{ behavior: "smooth", block: "start" \}\)/, "Product editing scrolls only after the editor is rendered");
  assert.match(productManagerSource, /RAM, where applicable/, "Existing Admin Product Manager supports RAM without a schema change");
  assert.match(productManagerSource, /TV & Video Equipment/, "Existing Admin Product Manager exposes the requested electronics taxonomy");
  assert.match(productManagerSource, /Accessories for Phones &amp; Tablets/, "Product Manager exposes the requested phone and tablet taxonomy");
  assert.match(productManagerSource, /Audio &amp; Music Equipment/, "Product Manager exposes the requested electronics taxonomy");
  const phonesPageSource = await readFile(path.join(projectRoot, "src/pages/MobilePhonesPage.tsx"), "utf8");
  const marketplaceSource = await readFile(path.join(projectRoot, "src/components/MarketplaceCatalogue.tsx"), "utf8");
  assert.doesNotMatch(phonesPageSource + marketplaceSource, /non-Apple|Product Manager|owner-published/, "Marketplace copy never excludes Apple or exposes admin instructions");
  const cartContextSource = await readFile(path.join(projectRoot, "src/context/CartContext.tsx"), "utf8");
  assert.match(cartContextSource, /\[getProductBySlug, backendStatus, loading, items, toast\]/, "Cart actions refresh their inventory lookup when admin products load or change");
  assert.match(cartContextSource, /backendStatus !== "supabase"/, "Production cart waits for authoritative inventory");
  const genericBuySource = await readFile(path.join(projectRoot, "src/components/buy/GenericBuyExperience.tsx"), "utf8");
  assert.doesNotMatch(genericBuySource, /stockQuantity:\s*Math\.max\(/, "Generic Buy pages never invent stock quantities");
  const siteStyles = await readFile(path.join(projectRoot, "src/index.css"), "utf8");
  assert.match(siteStyles, /\.admin-product-editor\s*\{[\s\S]*scroll-margin-top:\s*calc\(var\(--admin-sticky-offset/, "Product editor uses the measured sticky-header offset");
  const headerSource = await readFile(path.join(projectRoot, "src/components/Header.tsx"), "utf8");
  const navLabels = ["Store", "Mac", "iPad", "iPhone", "Watch", "AirPods", "Accessories", "Others", "Support"];
  for (let i = 0; i < navLabels.length - 1; i++) {
    const current = `label: "${navLabels[i]}"`;
    const next = `label: "${navLabels[i + 1]}"`;
    assert.ok(
      headerSource.indexOf(current) !== -1 && headerSource.indexOf(current) < headerSource.indexOf(next),
      `${navLabels[i]} appears before ${navLabels[i + 1]} in the global navigation order`
    );
  }
  assert.doesNotMatch(headerSource, /label: "Services"/, "Global navigation omits obsolete multi-tier dropdowns");
  assert.doesNotMatch(headerSource, /site-promo-bar/, "Global navigation omits stacked promotional banners");
  const homepageSource = await readFile(path.join(projectRoot, "src/pages/HomePage.tsx"), "utf8");
  const iphoneShowcase = await bundle(path.join(projectRoot, "src/components/IphoneCinematicShowcase.tsx"), path.join(outdir, "iphoneShowcase.mjs"));
  const showcaseSlugs = ["iphone-17-pro-max", "iphone-17-pro", "iphone-air", "iphone-16-plus"];
  assert.deepEqual(iphoneShowcase.getIphoneShowcaseScenes(showcaseSlugs.slice().reverse().map((slug) => ({ slug }))).map((scene) => scene.slug), showcaseSlugs, "Cinematic iPhones keep the approved product-led scene order");
  assert.deepEqual(iphoneShowcase.getIphoneShowcaseScenes([{ slug: "iphone-17-pro" }, { slug: "apple-watch" }, { slug: "iphone-18" }]).map((scene) => scene.slug), ["iphone-17-pro"], "Showcase uses only supported models present in the active catalogue");
  assert.equal(iphoneShowcase.getIphoneShowcaseScenes([]).length, 0, "Empty catalogue does not invent showcase models");
  assert.equal((homepageSource.match(/<IphoneCinematicShowcase/g) ?? []).length, 0, "The former iPhone 17 cinematic showcase is removed from the homepage");
  const defaultCmsSource = await readFile(path.join(projectRoot, "src/cms/defaultCmsData.ts"), "utf8");
  const defaultHomepageSliceStart = defaultCmsSource.indexOf("export const defaultHomepageContent");
  const defaultHomepageSource =
    defaultHomepageSliceStart >= 0 ? defaultCmsSource.slice(defaultHomepageSliceStart) : defaultCmsSource;
  const homepageCombinedSource = `${homepageSource}\n${defaultHomepageSource}`;
  // Reference homepage section definitions live in defaultHomepageContent (src/cms/defaultCmsData.ts), imported by HomePage.tsx
  const sectionIds = ["iphone-18-pro", "iphone-duo", "watch-series-12", "watch-ultra-4", "airpods-pro-3", "ipad-air", "macbook-air", "visa-card-trading", "mac-mini"];
  let priorSectionIndex = -1;
  for (const id of sectionIds) {
    const sectionIndex = defaultHomepageSource.indexOf(`id: "${id}"`);
    assert.ok(sectionIndex > priorSectionIndex, `${id} follows the reference homepage section order`);
    priorSectionIndex = sectionIndex;
  }
  assert.match(homepageSource, /activeHeroes\.map\([\s\S]*tileGridRows\.map\([\s\S]*<ServiceFlyerCarousel\b/, "Homepage keeps the approved heroes and tiles ahead of service flyers");
  assert.match(homepageSource, /Our Services[\s\S]*Professional device repairs and support from Buy & Sell GH\./, "Original service flyers have the requested heading and support text");
  assert.doesNotMatch(homepageSource, /More to explore\.|EditorialCarousel|home-ref-promo-card/, "The former editorial carousel and promotional cards are removed");
  assert.match(homepageSource, /home-ref-hero-image/, "The homepage hero uses the approved responsive still image renderer");
  assert.match(homepageCombinedSource, /\/products\/homepage\/iphone-18-pro-hero-2x\.webp/, "The homepage uses the approved iPhone 18 Pro hero asset");
  assert.doesNotMatch(homepageSource, /HomepageVideoShowcase|home-product-reel/, "Homepage keeps the approved still-image heroes");
  assert.doesNotMatch(homepageSource, /iphone-18-pro-cinematic\.webp/, "The rejected generated iPhone 18 Pro hardware is not used");
  for (const filename of ["iphone-duo.webp", "watch-series-12.webp", "watch-ultra-4.webp"]) {
    const image = await readFile(path.join(projectRoot, "public/products/homepage", filename));
    assert.equal(image.toString("ascii", 0, 4), "RIFF", `${filename} is a real WebP asset`);
    assert.equal(image.toString("ascii", 8, 12), "WEBP", `${filename} is a real WebP asset`);
    assert.match(homepageCombinedSource, new RegExp(`/products/homepage/${filename}`), `${filename} is used by the homepage`);
  }
  const airpodsImg = await readFile(path.join(projectRoot, "public/products/story/airpods-pro-3-apple.jpg"));
  assert.equal(airpodsImg[0], 0xff, "The supplied AirPods Pro 3 image is a JPEG asset");
  assert.equal(airpodsImg[1], 0xd8, "The supplied AirPods Pro 3 image has a valid JPEG header");
  assert.match(homepageCombinedSource, /image:\s*"\/products\/story\/airpods-pro-3-apple\.jpg"/, "AirPods Pro 3 homepage tile uses the restored static image");
  assert.doesNotMatch(defaultHomepageSource, /id:\s*"airpods-pro-3"[\s\S]*?video:/, "AirPods Pro 3 homepage tile has no video playback");
  const airpodsVideo = await readFile(path.join(projectRoot, "public/videos/homepage/airpods-pro-3-lifestyle.mp4"));
  assert.equal(airpodsVideo.toString("ascii", 4, 8), "ftyp", "AirPods Pro 3 lifestyle video is a real MP4");
  const airpodsMobileVideo = await readFile(path.join(projectRoot, "public/videos/homepage/airpods-pro-3-lifestyle-mobile.mp4"));
  assert.equal(airpodsMobileVideo.toString("ascii", 4, 8), "ftyp", "AirPods Pro 3 mobile lifestyle video is a real MP4");
  assert.ok(airpodsMobileVideo.length < airpodsVideo.length, "The mobile video is smaller than the desktop source");
  const airpodsPoster = await readFile(path.join(projectRoot, "public/videos/homepage/airpods-pro-3-lifestyle-poster.webp"));
  assert.equal(airpodsPoster.toString("ascii", 0, 4), "RIFF", "AirPods Pro 3 video poster is a real WebP");
  assert.doesNotMatch(homepageCombinedSource, /airpods-5-lifestyle\.webp|id: "airpods-5"/, "The homepage no longer promotes AirPods 5");
  for (const filename of ["repairs.png", "installment-payment.png", "upgrade-and-save.png", "sell-your-device.png", "refer-a-friend.png"]) {
    const image = await readFile(path.join(projectRoot, "public/services", filename));
    assert.equal(image.toString("ascii", 1, 4), "PNG", `${filename} is an original PNG service flyer`);
    assert.match(homepageCombinedSource, new RegExp(`/services/${filename.replace(".", "\\.")}`), `${filename} is linked from the homepage carousel`);
  }
  for (const route of ["/iphone/iphone-18-pro", "/shop/buy-iphone/iphone-18-pro", "/airpods/airpods-pro-3", "/shop/buy-airpods/airpods-pro-3", "/ipad/ipad-air", "/shop/buy-ipad/ipad-air", "/gift-cards", "/mac-mini", "/shop/buy-mac/mac-mini"]) {
    assert.match(homepageCombinedSource, new RegExp(`to: "${route}"`), `${route} remains linked on the homepage`);
  }
  const macMiniHandImg = await readFile(path.join(projectRoot, "public/products/homepage/mac-mini-device.jpg"));
  assert.equal(macMiniHandImg[0], 0xff, "Mac mini hand image is a JPEG asset");
  assert.equal(macMiniHandImg[1], 0xd8, "Mac mini hand image has a valid JPEG header");
  assert.match(homepageCombinedSource, /\/products\/homepage\/mac-mini-device\.jpg/, "Mac mini homepage tile uses the hand holding device asset");
  for (const filename of ["homepage-ipad-air-white.webp", "homepage-visa-card-white.webp"]) {
    const image = await readFile(path.join(projectRoot, "src/assets/homepage", filename));
    assert.equal(image.toString("ascii", 0, 4), "RIFF", `${filename} is a real WebP asset`);
    assert.match(homepageCombinedSource, new RegExp(filename), `${filename} is used by the homepage`);
  }
  const homepageCss = await readFile(path.join(projectRoot, "src/styles/homepage-reference.css"), "utf8");
  assert.match(homepageCss, /var\(--brand-gold\)/, "Homepage CTAs use the existing Buy & Sell GH yellow");
  assert.match(homepageCss, /@media \(max-width: 620px\)/, "Homepage includes a stacked mobile layout");
  assert.match(homepageCss, /\.home-ref-service-track[\s\S]*scroll-snap-type: x mandatory/, "Service flyers use horizontal snap scrolling");
  assert.match(homepageCss, /\.home-ref-service-card[\s\S]*aspect-ratio:\s*2\s*\/\s*3[\s\S]*\.home-ref-service-card img[\s\S]*object-fit:\s*(?:contain|cover)/, "Service flyers preserve 2:3 poster framing without distorting text");
  const appSource = await readFile(path.join(projectRoot, "src/App.tsx"), "utf8");
  for (const familyPath of ["iphone", "mac", "ipad", "watch", "airpods", "accessories"]) {
    assert.match(appSource, new RegExp(`path="/${familyPath}"`), `${familyPath} has a canonical product-family route`);
    assert.match(appSource, new RegExp(`path="/${familyPath}/:slug"`), `${familyPath} has an editorial product-story route`);
  }
  assert.match(appSource, /path="\/shop\/buy-iphone\/:slug"/, "iPhone buying is separated from editorial storytelling");
  assert.match(appSource, /path="\/shop\/buy-mac\/:slug"/, "Mac buying is separated from editorial storytelling");
  assert.equal(productExperience.productFamilies.iphone.path, "/iphone", "Product experience exposes the canonical iPhone family path");
  assert.equal(productExperience.getProductStory("iphone", "iphone-18-pro").buyPath, "/shop/buy-iphone/iphone-18-pro", "iPhone 18 Pro story links to the dedicated buying flow");
  assert.equal(productExperience.getProductStory("accessories", "charging-and-power").buyPath, "/shop/buy-accessory/charging-and-power", "Accessories featured Learn More route has a matching enquiry journey");
  const editorialSlugs = [
    "iphone-18-pro",
    "iphone-duo",
    "apple-watch-series-12",
    "apple-watch-ultra-4",
    "airpods-5",
    "airpods-pro-3",
    "macbook-air",
    "macbook-pro",
    "mac-mini",
    "ipad-air",
    "ipad-pro",
  ];
  for (const coreSlug of editorialSlugs) {
    assert.ok(editorialStories.editorialStories[coreSlug], `Core Learn More story "${coreSlug}" is configured`);
  }
  assert.ok(Object.keys(editorialStories.editorialStories).length >= 23, "All 23 expanded Learn More editorial stories are configured");
  for (const [slug, filename] of [
    ["iphone-18-pro", "iphone-18-pro-cinematic-20261011.mp4"],
    ["iphone-duo", "iphone-duo-showcase.mp4"],
  ]) {
    const src = `/videos/learn-more/${filename}`;
    assert.equal(editorialStories.editorialStories[slug].cinematicVideo.src, src, `${slug} uses its supplied showcase clip`);
    const video = await readFile(path.join(projectRoot, "public/videos/learn-more", filename));
    assert.equal(video.toString("ascii", 4, 8), "ftyp", `${filename} is a real MP4 asset`);
  }
  assert.equal(editorialStories.editorialStories["apple-watch-series-12"].cinematicVideo, undefined, "Watch Series 12 editorial story keeps its approved video-free layout");
  assert.equal(productExperience.getProductStory("watch", "apple-watch-series-12").media.src, "/videos/learn-more/watch-series-12-showcase.mp4", "Watch Series 12 fallback story uses the same clip");
  assert.equal(editorialStories.editorialStories["iphone-18-pro"].cinematicVideo.mobileSrc, "/videos/learn-more/iphone-18-pro-cinematic-20261011.mp4", "iPhone 18 Pro mobile story uses the supplied clip too");
  assert.equal(editorialStories.editorialStories["iphone-18-pro"].cinematicVideo.poster, "/products/story/iphone-18-pro-cinematic-poster-20261011.webp", "iPhone 18 Pro story uses a poster from the new clip");
  const iphonePoster = await readFile(path.join(projectRoot, "public/products/story/iphone-18-pro-cinematic-poster-20261011.webp"));
  assert.equal(iphonePoster.toString("ascii", 0, 4), "RIFF", "iPhone 18 Pro video poster is a real WebP");
  assert.equal(productExperience.getProductStory("iphone", "iphone-18-pro").media.src, "/videos/learn-more/iphone-18-pro-cinematic-20261011.mp4", "iPhone 18 Pro fallback story uses the same clip");
  assert.equal(editorialStories.editorialStories["apple-watch-ultra-4"].cinematicVideo.src, "/videos/learn-more/watch-ultra-4-cinematic-20261011.mp4", "Watch Ultra 4 story uses the supplied clean video");
  assert.equal(productExperience.getProductStory("watch", "apple-watch-ultra-4").media.src, "/videos/learn-more/watch-ultra-4-cinematic-20261011.mp4", "Watch Ultra 4 fallback story uses the same video");
  const ultraVideo = await readFile(path.join(projectRoot, "public/videos/learn-more/watch-ultra-4-cinematic-20261011.mp4"));
  assert.equal(ultraVideo.toString("ascii", 4, 8), "ftyp", "Watch Ultra 4 cinematic is a real MP4");
  const airpodsPro3Story = editorialStories.editorialStories["airpods-pro-3"];
  assert.equal(airpodsPro3Story.cinematicVideo.src, "/videos/homepage/airpods-pro-3-lifestyle.mp4", "AirPods Pro 3 story includes the cinematic lifestyle video");
  assert.equal(airpodsPro3Story.cinematicVideo.mobileSrc, "/videos/homepage/airpods-pro-3-lifestyle-mobile.mp4", "AirPods Pro 3 story includes mobile-optimized video source");
  assert.equal(airpodsPro3Story.cinematicVideo.poster, "/videos/homepage/airpods-pro-3-lifestyle-poster.webp", "AirPods Pro 3 story includes video poster fallback");
  assert.equal(airpodsPro3Story.buyPath, "/shop/buy-airpods/airpods-pro-3", "AirPods Pro 3 never links to AirPods 5 pricing");
  assert.ok(airpodsPro3Story.chapters.length + airpodsPro3Story.information.items.length >= 8 && airpodsPro3Story.highlights.length + airpodsPro3Story.chapters.length + airpodsPro3Story.information.items.length >= 10, "AirPods Pro 3 explains all core feature topics across highlights, chapters, and information");
  assert.doesNotMatch(JSON.stringify(airpodsPro3Story), /AirPods 5|airpods-5/, "AirPods Pro 3 story contains no AirPods 5 copy or imagery");
  const productBuySource = await readFile(path.join(projectRoot, "src/pages/ProductBuyPage.tsx"), "utf8");
  assert.ok(productBuySource.indexOf("allProducts.find((product) => product.slug === slug)") < productBuySource.indexOf("resolveCandidates(activeProducts, family, slug)"),
    "Exact catalog products win over image-eligible partial slug matches");
  assert.ok(productBuySource.indexOf('slug === "airpods-pro-3"') < productBuySource.indexOf('slug === "airpods-5"'), "AirPods Pro 3 resolves through its own catalogue product before the legacy AirPods 5 flow");
  for (const slug of editorialSlugs) {
    const story = editorialStories.editorialStories[slug];
    assert.ok(story.hero.src && story.hero.alt, `${slug} has accessible hero imagery`);
    assert.ok(story.highlights.length >= 3 && story.highlights.length <= 5, `${slug} has a focused highlights rail`);
    assert.ok(story.chapters.length >= 1, `${slug} has editorial chapters`);
    assert.ok(story.chapters.every((chapter) => chapter.copy && chapter.copy.length >= 80), `${slug} explains every major chapter`);
    assert.equal(story.information.items.length, 4, `${slug} has a complete two-column information section`);
    assert.ok(story.information.items.every((item) => item.description.length >= 80), `${slug} explains every information item`);
    assert.ok(story.buyPath.startsWith("/shop/buy-") || story.buyPath.startsWith("/pre-order?"), `${slug} uses its existing commerce flow`);
    assert.deepEqual(story.chapters.filter((chapter) => !chapter.image).map((chapter) => chapter.id), [], `${slug} includes imagery for every editorial chapter`);
    for (const media of [story.hero, ...story.highlights.map((item) => item.image), ...story.chapters.flatMap((item) => item.image ? [item.image] : []), ...(story.finalImage ? [story.finalImage] : [])]) {
      assert.ok(!/\.(mp4|webm)$/i.test(media.src), `${slug} uses still media`);
    }
  }
  const editorialComponentSource = await readFile(path.join(projectRoot, "src/components/EditorialProductStory.tsx"), "utf8");
  assert.match(editorialComponentSource, /story\.slug === "iphone-18-pro" \? <Iphone18ProEducation/, "The iPhone 18 Pro uses its focused educational story");
  const education = iphoneEducation.iphone18ProEducation;
  assert.equal(education.chapters.length, 8, "The educational story preserves all eight chapters");
  assert.equal(education.chapters.flatMap((chapter) => [...chapter.imagesBefore, ...chapter.imagesAfter]).length + 1, 5, "The educational story uses five focused product images");
  const educationCopy = JSON.stringify(education);
  assert.match(educationCopy, /iphone-18-pro-supplied-blue-front-back\.jpg/, "The educational display section includes the recovered Glacier composition");
  assert.match(educationCopy, /iphone-18-pro-supplied-four-finishes\.jpg/, "The educational camera section includes the recovered rear-finish lineup");
  assert.doesNotMatch(educationCopy, /A19 Pro|titanium|2500 nits/i, "The educational story omits superseded hardware claims");
  assert.match(education.before.specsUrl, /apple\.com\/iphone-18-pro\/specs\//, "The educational story links to Apple's published specifications");
  assert.equal((editorialComponentSource.match(/className="editorial-buy"/g) ?? []).length, 2, "Editorial stories have a hero CTA and an optional final-image CTA");
  assert.doesNotMatch(editorialComponentSource, /editorial-subnav|editorial-close/, "Editorial stories omit duplicate product navigation and closing purchase banner");
  const productFamilySource = await readFile(path.join(projectRoot, "src/pages/ProductFamilyPage.tsx"), "utf8");
  assert.doesNotMatch(productFamilySource, /<FamilyLocalNav/, "Product family pages omit duplicate page-specific navigation");
  const instantSearchSource = await readFile(path.join(projectRoot, "src/components/InstantSearch.tsx"), "utf8");
  assert.match(instantSearchSource, /isUkOnly \? "UK Used" : isApple \? "Store" : "Marketplace"/, "Search labels UK Used, Store, and Marketplace results distinctly");
  const storeDiscoverySource = await readFile(path.join(projectRoot, "src/components/StoreDiscovery.tsx"), "utf8");
  assert.match(storeDiscoverySource, /IntersectionObserver/, "Below-fold Store campaign video pauses outside the viewport");
  assert.match(storeDiscoverySource, /prefers-reduced-motion: reduce/, "Store campaign media respects reduced-motion preferences");
  assert.match(appSource, /path="\/phones-tablets"/, "Phones & Tablets has a dedicated public route");
  assert.match(appSource, /path="\/electronics"/, "Electronics has a dedicated public route");
  assert.match(appSource, /path="\/mac-mini"/, "Mac mini has a dedicated launch route");
  const macMiniBuySource = await readFile(path.join(projectRoot, "src/components/buy/MacMiniBuyExperience.tsx"), "utf8");
  assert.match(macMiniBuySource, /Apple M6 \(12-core CPU \/ 12-core GPU\)/, "Mac mini Buy lists Apple's M6 chip correctly");
  assert.match(macMiniBuySource, /Apple M5 Pro \(15-core CPU \/ 16-core GPU\)/, "Mac mini Buy lists Apple's M5 Pro chip correctly");
  assert.match(macMiniBuySource, /resolveConfiguredPrice\(catalogProduct/, "Mac mini Buy preserves catalogue-backed price resolution");
  assert.match(appSource, /path="\/mac-studio"/, "Mac Studio has a dedicated launch route");
  const newMacLaunchSource = await readFile(path.join(projectRoot, "src/data/newMacLaunches.ts"), "utf8");
  assert.match(newMacLaunchSource, /Mac mini \(M6 or M5 Pro\)/, "Mac mini preorder preserves both announced chip options");
  assert.match(newMacLaunchSource, /Mac Studio \(M5 Max or M5 Ultra\)/, "Mac Studio preorder preserves both announced chip options");
  assert.match(newMacLaunchSource, /\/pre-order\?category=Mac&model=/, "New Mac CTAs use the existing model-prefilled preorder flow");
  const macStudioCopy = JSON.stringify(macStudio.macStudioStory);
  assert.match(macStudioCopy, /Wi-Fi 7 and Bluetooth 6/, "Launch stories include verified connectivity details");
  assert.match(macStudioCopy, /Up to 512GB unified memory/, "Mac Studio story includes the verified M5 Ultra memory ceiling");

  const migration012 = await readFile(path.join(projectRoot, "supabase/migrations/012_admin_mfa_hardening.sql"), "utf8");
  assert.match(migration012, /auth\.jwt\(\)\s*->>\s*'aal'.*'aal2'/s, "Admin database helpers require AAL2");
  assert.match(migration012, /private\.order_request_rate_limits/, "Order rate limits are stored outside the Data API schema");
  assert.match(migration012, /jsonb_array_length\(items_payload\)\s*>\s*25/, "Order RPC wrapper enforces 25 cart lines");
  assert.doesNotMatch(migration012, /(?:delete\s+from|update)\s+public\.(?:products|orders|admin_profiles)/i, "MFA migration does not mutate commercial or admin data");

  const vercelConfig = JSON.parse(await readFile(path.join(projectRoot, "vercel.json"), "utf8"));
  const globalHeaders = vercelConfig.headers.find((entry) => entry.source === "/(.*)").headers;
  const headerMap = Object.fromEntries(globalHeaders.map((header) => [header.key, header.value]));
  assert.match(headerMap["Content-Security-Policy"], /frame-ancestors 'none'/, "CSP blocks framing");
  assert.match(headerMap["Strict-Transport-Security"], /max-age=63072000/, "HSTS is configured for two years");

  // Universal Product Color Selector Verification
  const productColors = await bundle(path.join(projectRoot, "src/utils/productColors.ts"), path.join(outdir, "productColors.mjs"));
  assert(productColors.resolveColorOption("Natural Titanium").hex === "#b5b0a8", "Natural titanium resolves accurate hex");
  assert(productColors.resolveColorOption("Silver").border === true, "Silver has border flag for pure white stages");
  assert(productColors.resolveColorOption("Space Black").hex === "#2b2b2d", "Space Black resolves accurate hex");

  const productColorImages = await bundle(path.join(projectRoot, "src/utils/productColorImages.ts"), path.join(outdir, "productColorImages.mjs"));
  const mbaTestProd = { id: "mba", slug: "macbook-air-13-m4", name: "MacBook Air", category: "MacBooks", price: 13500, available: true, stockStatus: "In Stock", stockQuantity: 5, storage: ["512GB"], colors: ["Midnight", "Silver"] };
  const mbaMidnightImg = productColorImages.resolveProductColorImage(mbaTestProd, "Midnight");
  const mbaSilverImg = productColorImages.resolveProductColorImage(mbaTestProd, "Silver");
  assert(mbaMidnightImg && mbaSilverImg && mbaMidnightImg !== mbaSilverImg, "MacBook Air resolves distinct images for distinct finishes");

  const cartWithColor = cart.addCartItem([], mbaTestProd, "512GB", "Midnight", 1, undefined, mbaMidnightImg);
  assert.equal(cartWithColor[0].colorImageSrc, mbaMidnightImg, "CartItem preserves selected color finish image");

  // Compound color resolution & WhatsApp product photo handoff verification
  const ipadCompoundImg = productColorImages.resolveProductColorImage(
    { id: "ia", slug: "ipad-air", name: "iPad Air", category: "iPads", price: 9800, available: true, stockStatus: "In Stock", stockQuantity: 5, storage: ["128GB"], colors: ["Blue", "Space Gray"] },
    "11-inch / Space Gray / Wi-Fi"
  );
  assert.equal(ipadCompoundImg, "/products/campaigns/ipad-air-space-gray.webp", "iPad Air compound color string resolves Space Gray finish image");
  const watchCompoundImg = productColorImages.resolveProductColorImage(
    { id: "aws12", slug: "apple-watch-series-12", name: "Apple Watch Series 12", category: "Watches", price: 8400, available: true, stockStatus: "In Stock", stockQuantity: 5, storage: ["46mm"], colors: ["Jet Black", "Silver"] },
    "Silver / Sport Band (Midnight, M/L)"
  );
  assert.equal(watchCompoundImg, "/products/campaigns/watch-series-12-product.webp", "Watch Series 12 compound color string resolves Silver finish image");

  // Verified colour gallery coverage checks (Phase 4)
  const colorGallery = await bundle(path.join(projectRoot, "src/utils/productColorGallery.ts"), path.join(outdir, "productColorGallery.mjs"));
  const duoCoverage = colorGallery.auditProductColorCoverage({
    id: "iphone-duo",
    slug: "iphone-duo",
    name: "iPhone Duo",
    category: "iPhones",
    price: 28000,
    available: true,
    stockStatus: "In Stock",
    stockQuantity: 3,
    storage: ["512GB"],
    colors: ["Space Black", "Pure White"],
  });
  assert.equal(duoCoverage.hasAllDedicatedPhotos, true, "iPhone Duo has dedicated Space Black and Pure White photography");
  const duoBlack = colorGallery.resolveColorGallery({ slug: "iphone-duo", selectedColor: "Space Black" });
  const duoWhite = colorGallery.resolveColorGallery({ slug: "iphone-duo", selectedColor: "Pure White" });
  assert.notEqual(duoBlack.mainImage?.src, duoWhite.mainImage?.src, "iPhone Duo switches between distinct Space Black and Pure White photos");
  const ultra2Coverage = colorGallery.auditProductColorCoverage({
    id: "apple-watch-ultra-2",
    slug: "apple-watch-ultra-2",
    name: "Apple Watch Ultra 2",
    category: "Apple Watches",
    price: 9200,
    available: true,
    stockStatus: "In Stock",
    stockQuantity: 2,
    storage: ["49mm"],
    colors: ["Natural Titanium", "Black Titanium"],
  });
  assert.equal(ultra2Coverage.hasAllDedicatedPhotos, true, "Apple Watch Ultra 2 has dedicated Natural Titanium and Black Titanium photography");
  const ps5SingleCoverage = colorGallery.auditProductColorCoverage({
    id: "ps5-slim-combo-offer",
    slug: "ps5-slim-combo-offer",
    name: "PS5 Slim Combo Offer",
    category: "Game Consoles",
    price: 7500,
    available: true,
    stockStatus: "In Stock",
    stockQuantity: 1,
    storage: ["1TB"],
    colors: ["White / Black"],
    images: [{ src: "/products/campaigns/ps5-slim-combo-desktop.webp", alt: "PS5 Slim Combo Offer" }],
  });
  assert.equal(ps5SingleCoverage.hasAllDedicatedPhotos, true, "Single-finish product with real photo resolves dedicated coverage");
  const placeholderCoverage = colorGallery.auditProductColorCoverage({
    id: "apple-magsafe-iphone-case",
    slug: "apple-magsafe-iphone-case",
    name: "Apple MagSafe iPhone Case",
    category: "Accessories",
    price: 450,
    available: true,
    stockStatus: "In Stock",
    stockQuantity: 5,
    storage: ["Standard"],
    colors: ["Colour to Confirm"],
  });
  assert.equal(placeholderCoverage.hasAllDedicatedPhotos, false, "Placeholder 'Colour to Confirm' is not falsely marked as dedicated colour photography");

  // Universal Multi-Angle Colour Switching, UK Used, Apple Watch Band, Admin Hydration & Media Usage Protection
  const iphoneAirSky = colorGallery.resolveColorGallery({ slug: "iphone-air", selectedColor: "Sky Blue" });
  const iphoneAirGold = colorGallery.resolveColorGallery({ slug: "iphone-air", selectedColor: "Light Gold" });
  assert.ok(iphoneAirSky.hasDedicatedColorImages && iphoneAirSky.images.length >= 3, "iPhone Air Sky Blue resolves multi-angle colour gallery");
  assert.ok(iphoneAirGold.hasDedicatedColorImages && iphoneAirGold.images.length >= 3, "iPhone Air Light Gold resolves multi-angle colour gallery");
  assert.ok(
    iphoneAirSky.images.every((img) => !iphoneAirGold.images.some((g) => g.src === img.src)),
    "Switching iPhone Air colour retains zero sibling-colour images"
  );

  // Brand New catalogue regressions: exact verified model/finish assets must remain
  // available, while untagged generic or sibling-model images stay suppressed.
  const strictIphone18Pro = colorGallery.resolveColorGallery({
    product: {
      id: "iphone-18-pro",
      slug: "iphone-18-pro",
      name: "iPhone 18 Pro",
      category: "iPhones",
      price: 20500,
      available: true,
      stockStatus: "In Stock",
      stockQuantity: 10,
      colors: ["Deep Burgundy", "Space Black", "Natural Titanium", "Light Blue"],
      images: [{ src: "/products/homepage/iphone-18-pro-hero-2x.webp", alt: "iPhone 18 Pro" }],
    },
    selectedColor: "Deep Burgundy",
    requireManagedImages: true,
  });
  assert.equal(strictIphone18Pro.source, "verified_static_color", "Brand New iPhone 18 Pro keeps its exact verified Deep Burgundy gallery");
  assert.ok(strictIphone18Pro.images.length >= 3, "Brand New iPhone 18 Pro retains its mapped multi-angle finish images");
  assert.ok(strictIphone18Pro.images.every((img) => /iphone 18 pro/i.test(img.alt) && /deep burgundy/i.test(img.alt)), "iPhone 18 Pro gallery images identify the selected model and finish");

  const strictIphone16ProNatural = colorGallery.resolveColorGallery({
    product: {
      id: "iphone-16-pro",
      slug: "iphone-16-pro",
      name: "iPhone 16 Pro",
      category: "iPhones",
      price: 22000,
      available: true,
      stockStatus: "In Stock",
      stockQuantity: 4,
      colors: ["Natural Titanium", "White Titanium", "Black Titanium"],
    },
    selectedColor: "Natural Titanium",
    requireManagedImages: true,
  });
  assert.equal(strictIphone16ProNatural.source, "verified_static_color", "Brand New iPhone 16 Pro retains its verified Natural Titanium gallery");
  assert.ok(strictIphone16ProNatural.images.length >= 2, "iPhone 16 Pro keeps its exact finish images");
  assert.ok(strictIphone16ProNatural.images.every((img) => /iPhone 16 Pro in Natural Titanium/i.test(img.alt)), "iPhone 16 Pro gallery excludes unrelated model imagery");
  assert.ok(strictIphone16ProNatural.images.every((img) => !img.src.includes("iphone-16-pro-max")), "iPhone 16 Pro excludes the Pro Max image");

  const strictIphone17ProSilver = colorGallery.resolveColorGallery({
    product: {
      id: "iphone-17-pro",
      slug: "iphone-17-pro",
      name: "iPhone 17 Pro",
      category: "iPhones",
      price: 22000,
      available: true,
      stockStatus: "In Stock",
      stockQuantity: 4,
      colors: ["Silver", "Cosmic Orange", "Deep Blue"],
    },
    selectedColor: "Silver",
    requireManagedImages: true,
  });
  assert.equal(strictIphone17ProSilver.source, "verified_static_color", "Brand New iPhone 17 Pro retains its verified Silver image");
  assert.equal(strictIphone17ProSilver.images.length, 1, "iPhone 17 Pro excludes the supplemental Pro Max angle");
  assert.ok(strictIphone17ProSilver.images.every((img) => /iPhone 17 Pro in Silver/i.test(img.alt)), "iPhone 17 Pro gallery identifies the exact model and finish");

  const strictMacbookAir13 = colorGallery.resolveColorGallery({
    product: {
      id: "macbook-air-13-inch-m4",
      slug: "macbook-air-13-inch-m4",
      name: "MacBook Air 13-inch (M4)",
      category: "MacBooks",
      price: 17500,
      available: true,
      stockStatus: "In Stock",
      stockQuantity: 10,
      colors: ["Sky Blue", "Silver", "Starlight", "Midnight"],
      images: [{ src: "/products/campaigns/macbook-air-cutout.webp", alt: "MacBook Air" }],
    },
    selectedColor: "Sky Blue",
    screenSize: "13-inch",
    requireManagedImages: true,
  });
  assert.equal(strictMacbookAir13.source, "verified_static_color", "Brand New MacBook Air 13-inch retains its exact verified Sky Blue gallery");
  assert.ok(strictMacbookAir13.images.some((img) => img.src.includes("sky-blue-13-studio.jpg")), "MacBook Air 13-inch uses its recorded 13-inch Sky Blue studio image");
  assert.ok(strictMacbookAir13.images.every((img) => /macbook air 13[- ]inch/i.test(img.alt)), "MacBook Air 13-inch gallery excludes 15-inch images");

  const strictMacbookAir13M3 = colorGallery.resolveColorGallery({
    product: {
      id: "macbook-air-13-inch-m3",
      slug: "macbook-air-13-inch-m3",
      name: "MacBook Air 13-inch (M3)",
      category: "MacBooks",
      price: 15800,
      available: true,
      stockStatus: "In Stock",
      stockQuantity: 10,
      colors: ["Midnight", "Silver", "Starlight", "Space Gray"],
      images: [{ src: "/products/campaigns/macbook-air-cutout.webp", alt: "MacBook Air" }],
    },
    selectedColor: "Midnight",
    screenSize: "13-inch",
    requireManagedImages: true,
  });
  assert.equal(strictMacbookAir13M3.source, "verified_static_color", "Brand New MacBook Air 13-inch M3 restores its verified Midnight gallery");
  assert.equal(strictMacbookAir13M3.images.length, 3, "MacBook Air 13-inch M3 uses its three mapped Midnight angles");
  assert.ok(strictMacbookAir13M3.images.every((img) => /MacBook Air 13-inch in Midnight/i.test(img.alt)), "MacBook Air 13-inch M3 gallery identifies its exact size and finish");
  assert.ok(strictMacbookAir13M3.images.every((img) => !/15-inch/.test(img.alt)), "MacBook Air 13-inch M3 excludes 15-inch images");

  const strictMacbookAir15 = colorGallery.resolveColorGallery({
    product: {
      id: "macbook-air-15-inch-m4",
      slug: "macbook-air-15-inch-m4",
      name: "MacBook Air 15-inch (M4)",
      category: "MacBooks",
      price: 23500,
      available: true,
      stockStatus: "In Stock",
      stockQuantity: 4,
      colors: ["Sky Blue", "Silver"],
      images: [{ src: "/products/campaigns/macbook-air-cutout.webp", alt: "MacBook Air" }],
    },
    selectedColor: "Sky Blue",
    screenSize: "15-inch",
    requireManagedImages: true,
  });
  assert.equal(strictMacbookAir15.source, "verified_static_color", "Brand New MacBook Air 15-inch retains its exact verified Sky Blue gallery");
  assert.ok(strictMacbookAir15.images.some((img) => img.src.includes("sky-blue-15-studio.jpg")), "MacBook Air 15-inch uses its recorded 15-inch Sky Blue studio image");
  assert.ok(strictMacbookAir15.images.every((img) => /macbook air 15[- ]inch/i.test(img.alt)), "MacBook Air gallery does not mix 13-inch images");

  const strictMacbookPro14 = colorGallery.resolveColorGallery({
    product: {
      id: "macbook-pro-14-inch-m4",
      slug: "macbook-pro-14-inch-m4",
      name: "MacBook Pro 14-inch (M4)",
      category: "MacBooks",
      price: 24500,
      available: true,
      stockStatus: "In Stock",
      stockQuantity: 10,
      colors: ["Space Black", "Silver"],
    },
    selectedColor: "Space Black",
    screenSize: "14-inch",
    requireManagedImages: true,
  });
  assert.equal(strictMacbookPro14.source, "verified_static_color", "Brand New MacBook Pro 14-inch restores its verified Space Black gallery");
  assert.equal(strictMacbookPro14.images.length, 3, "MacBook Pro 14-inch uses its three mapped Space Black angles");
  assert.ok(strictMacbookPro14.images.every((img) => /MacBook Pro 14-inch in Space Black/i.test(img.alt)), "MacBook Pro 14-inch gallery images identify the selected chassis and finish");
  assert.ok(strictMacbookPro14.images.every((img) => !/16-inch/.test(img.alt)), "MacBook Pro 14-inch excludes 16-inch images");

  const strictMacbookPro16 = colorGallery.resolveColorGallery({
    product: {
      id: "macbook-pro-16-inch-m5-pro-m5-max",
      slug: "macbook-pro-16-inch-m5-pro-m5-max",
      name: "MacBook Pro 16-inch (M5 Pro / M5 Max)",
      category: "MacBooks",
      price: 41500,
      available: true,
      stockStatus: "In Stock",
      stockQuantity: 10,
      colors: ["Space Black", "Silver"],
    },
    selectedColor: "Space Black",
    screenSize: "16-inch",
    requireManagedImages: true,
  });
  assert.equal(strictMacbookPro16.source, "verified_static_color", "Brand New MacBook Pro 16-inch restores its verified Space Black gallery");
  assert.equal(strictMacbookPro16.images.length, 3, "MacBook Pro 16-inch uses its three mapped Space Black angles");
  assert.ok(strictMacbookPro16.images.every((img) => /MacBook Pro 16-inch in Space Black/i.test(img.alt)), "MacBook Pro 16-inch gallery images identify the selected chassis and finish");
  assert.ok(strictMacbookPro16.images.every((img) => !/14-inch/.test(img.alt)), "MacBook Pro 16-inch excludes 14-inch images");

  const strictIphone17ProMaxSilver = colorGallery.resolveColorGallery({
    product: {
      id: "iphone-17-pro-max",
      slug: "iphone-17-pro-max",
      name: "iPhone 17 Pro Max",
      category: "iPhones",
      price: 22500,
      available: true,
      stockStatus: "In Stock",
      stockQuantity: 10,
      colors: ["Silver", "Cosmic Orange", "Deep Blue"],
    },
    selectedColor: "Silver",
    requireManagedImages: true,
  });
  assert.equal(strictIphone17ProMaxSilver.source, "verified_static_color", "Brand New iPhone 17 Pro Max retains its exact Silver image");
  assert.ok(strictIphone17ProMaxSilver.images.some((img) => img.src.includes("silver-max-studio.jpg")), "iPhone 17 Pro Max uses its Max-specific Silver asset");
  assert.ok(strictIphone17ProMaxSilver.images.every((img) => !img.src.endsWith("/silver-studio.jpg")), "iPhone 17 Pro Max excludes the standard Pro Silver image");

  const strictIphone16ProMaxDesert = colorGallery.resolveColorGallery({
    product: {
      id: "iphone-16-pro-max",
      slug: "iphone-16-pro-max",
      name: "iPhone 16 Pro Max",
      category: "iPhones",
      price: 23800,
      available: true,
      stockStatus: "In Stock",
      stockQuantity: 2,
      colors: ["Desert Titanium", "Natural Titanium", "White Titanium", "Black Titanium"],
      images: [{ src: "/products/colors/iphone-16-pro-desert-titanium.png", alt: "iPhone 16 Pro in Desert Titanium" }],
    },
    selectedColor: "Desert Titanium",
    requireManagedImages: true,
  });
  assert.equal(strictIphone16ProMaxDesert.source, "verified_static_color", "Brand New iPhone 16 Pro Max keeps its exact Desert Titanium product image");
  assert.ok(strictIphone16ProMaxDesert.mainImage?.src.includes("iphone-16-pro-max"), "iPhone 16 Pro Max uses the matching Pro Max asset");
  assert.match(strictIphone16ProMaxDesert.mainImage?.alt || "", /iPhone 16 Pro Max in Desert Titanium/i, "iPhone 16 Pro Max image alt text names the actual model and finish");

  const strictIphone16ProMaxNatural = colorGallery.resolveColorGallery({
    slug: "iphone-16-pro-max",
    selectedColor: "Natural Titanium",
    product: {
      id: "iphone-16-pro-max",
      slug: "iphone-16-pro-max",
      name: "iPhone 16 Pro Max",
      category: "iPhones",
      price: 23800,
      available: true,
      stockStatus: "In Stock",
      stockQuantity: 2,
      colors: ["Desert Titanium", "Natural Titanium", "White Titanium", "Black Titanium"],
      images: [{ src: "/products/colors/iphone-16-pro-natural-titanium.png", alt: "iPhone 16 Pro in Natural Titanium" }],
    },
    requireManagedImages: true,
  });
  assert.equal(strictIphone16ProMaxNatural.source, "empty", "Unverified iPhone 16 Pro Max finishes remain suppressed instead of showing Pro images");
  assert.equal(strictIphone16ProMaxNatural.images.length, 0, "Ambiguous 16 Pro Max generic images do not appear for another finish");

  const strictIphone18ProMax = colorGallery.resolveColorGallery({
    slug: "iphone-18-pro-max",
    selectedColor: "Deep Burgundy",
    product: {
      id: "iphone-18-pro-max",
      slug: "iphone-18-pro-max",
      name: "iPhone 18 Pro Max",
      category: "iPhones",
      price: 22500,
      available: true,
      stockStatus: "In Stock",
      stockQuantity: 4,
      colors: ["Deep Burgundy", "Space Black", "Natural Titanium", "Light Blue"],
      images: [{ src: "/products/homepage/iphone-18-pro-hero-2x.webp", alt: "iPhone 18 Pro" }],
    },
    requireManagedImages: true,
  });
  assert.equal(strictIphone18ProMax.source, "empty", "iPhone 18 Pro images are not reused for the unverified Pro Max model");
  assert.equal(strictIphone18ProMax.images.length, 0, "Unverified iPhone 18 Pro Max gallery remains safely suppressed");

  const ukUsed15ProBlack = colorGallery.resolveColorGallery({ slug: "iphone-15-pro", selectedColor: "Black Titanium" });
  const ukUsed15ProWhite = colorGallery.resolveColorGallery({ slug: "iphone-15-pro", selectedColor: "White Titanium" });
  assert.ok(ukUsed15ProBlack.hasDedicatedColorImages && ukUsed15ProWhite.hasDedicatedColorImages, "UK Used iPhone 15 Pro has genuine colour-specific photos for Black Titanium and White Titanium");
  assert.notEqual(ukUsed15ProBlack.mainImage?.src, ukUsed15ProWhite.mainImage?.src, "UK Used iPhone 15 Pro switches distinct colour photos cleanly");

  const neoCitrus = colorGallery.resolveColorGallery({ slug: "macbook-neo", selectedColor: "Citrus" });
  const neoIndigo = colorGallery.resolveColorGallery({ slug: "macbook-neo", selectedColor: "Indigo" });
  assert.ok(neoCitrus.images.length >= 3 && neoIndigo.images.length >= 3, "MacBook Neo finishes resolve 3-angle colour galleries");
  assert.notEqual(neoCitrus.mainImage?.src, neoIndigo.mainImage?.src, "MacBook Neo switches between Citrus and Indigo cleanly");

  const watchUltraOcean = colorGallery.resolveColorGallery({
    slug: "apple-watch-ultra-4",
    selectedColor: "Natural Titanium",
    watchBandStyle: "Ocean Band",
    watchBandColor: "Black",
  });
  const watchUltraAlpine = colorGallery.resolveColorGallery({
    slug: "apple-watch-ultra-4",
    selectedColor: "Natural Titanium",
    watchBandStyle: "Alpine Loop",
    watchBandColor: "Olive",
  });
  assert.ok(watchUltraOcean.bandImage && watchUltraAlpine.bandImage, "Apple Watch Ultra 4 resolves genuine Watch Band studio views");
  assert.notEqual(watchUltraOcean.bandImage.src, watchUltraAlpine.bandImage.src, "Switching Apple Watch Band style/colour updates the labeled Band Detail image");
  assert.equal(watchUltraOcean.mainImage?.src, watchUltraAlpine.mainImage?.src, "Changing Watch Band preserves the selected Watch Case Finish hero image");
  assert.equal(colorGallery.deriveWatchCaseMaterial({ slug: "apple-watch-series-11", name: "Apple Watch Series 11" }, "Natural"), "Polished Titanium", "Watch Series 11 Natural derives Polished Titanium case material");
  assert.equal(colorGallery.deriveWatchCaseMaterial({ slug: "apple-watch-series-11", name: "Apple Watch Series 11" }, "Rose Gold"), "Aluminum", "Watch Series 11 Rose Gold derives Aluminum case material");

  const magsafeSky = colorGallery.resolveColorGallery({ slug: "apple-usb-c-to-magsafe-3-cable", selectedColor: "Sky Blue" });
  const magsafeMidnight = colorGallery.resolveColorGallery({ slug: "apple-usb-c-to-magsafe-3-cable", selectedColor: "Midnight" });
  assert.ok(magsafeSky.images.length >= 3 && magsafeMidnight.images.length >= 3, "MagSafe 3 Cable resolves 3-angle colour galleries per finish");
  assert.notEqual(magsafeSky.mainImage?.src, magsafeMidnight.mainImage?.src, "MagSafe 3 Cable switches between Sky Blue and Midnight");

  const verifiedAssets = colorGallery.getAllVerifiedColorGalleryAssets();
  assert.ok(verifiedAssets.length >= 300, "Admin Media Library introspection exposes all 300+ verified colour and Watch band assets");

  const buyGalleryRepo = await bundle(path.join(projectRoot, "src/cms/buyGalleryRepository.ts"), path.join(outdir, "buyGalleryRepository.mjs"));
  const hydratedAir = buyGalleryRepo.hydrateProductBuyGallery({
    id: "iphone-air",
    slug: "iphone-air",
    name: "iPhone Air",
    category: "iPhones",
    price: 16500,
    available: true,
    stockStatus: "In Stock",
    stockQuantity: 4,
    storage: ["256GB"],
    colors: ["Sky Blue", "Cloud White", "Space Black", "Light Gold"],
  }, null);
  assert.ok(
    hydratedAir.colorVariantGalleries?.["iphone-air::sky-blue"]?.length >= 3 &&
    hydratedAir.colorVariantGalleries?.["iphone-air::light-gold"]?.length >= 3,
    "Admin gallery hydration exposes all verified public multi-angle photos directly for editing"
  );

  // Verify empty colour_options fallback on live Supabase flagship rows without overriding custom colours
  const sbProductRepo = await bundle(path.join(projectRoot, "src/catalog/supabaseProductRepository.ts"), path.join(outdir, "sbProductRepo.mjs"));
  const ultraRowHydrated = sbProductRepo.rowToProduct({
    id: "apple-watch-ultra-4",
    slug: "apple-watch-ultra-4",
    name: "Apple Watch Ultra 4",
    brand: "Apple",
    category: "Apple Watches",
    subcategory: null,
    model: "Apple Watch Ultra 4",
    generation: null,
    description: "Titanium rugged watch",
    short_description: null,
    price: 12000,
    previous_price: null,
    price_on_request: false,
    condition: "Brand New",
    storage_options: ["49mm"],
    colour_options: [],
    default_colour: null,
    battery_health: null,
    warranty: null,
    stock_quantity: 10,
    stock_status: "In Stock",
    featured: true,
    new_arrival: true,
    popular: true,
    available: true,
    images: [],
    primary_image: 0,
    specifications: [],
    included_items: [],
    delivery_information: null,
    created_at: "2026-01-01",
    updated_at: "2026-01-01",
    archived: false,
    tags: [],
  });
  assert.deepEqual(
    ultraRowHydrated.colors,
    ["Natural Titanium", "Black Titanium"],
    "Empty Supabase colour_options on flagship Watch Ultra 4 hydrates authentic finishes"
  );

  assert.ok(decodeURIComponent(productUrl).includes("Product photo: https://"), "Product WhatsApp link includes absolute product photo URL");
  assert.ok(decodedOrderRequest.includes("Photo: https://"), "Order request WhatsApp handoff includes absolute product photo URL");

  // Homepage iPhone 18 Pro hero stability verification
  assert.match(homepageSource, /<source[\s\S]*media="\(max-width: 768px\)"[\s\S]*srcSet=\{mobileImg\}/, "HomePage provides a responsive mobile hero image");
  assert.match(homepageSource, /fetchPriority=\{priority \? "high" : undefined\}/, "HomePage prioritizes the first hero image");
  assert.match(homepageSource, /decoding=\{priority \? "sync" : "async"\}/, "HomePage decodes priority hero artwork synchronously to prevent hero flash");
  const cmsRepoSource = await readFile(path.join(projectRoot, "src/cms/supabaseCmsRepository.ts"), "utf8");
  assert.match(cmsRepoSource, /1792586241422-iphone-18-pro-the-new-features-you-should-try-1\.jpg/, "Supabase CMS normalizes the iPhone 18 Pro hero URL to local preloaded asset");

  // Admin MFA Handover & Secret Protection Verification
  const adminAuthSource = await readFile(path.join(projectRoot, "src/admin/AdminAuth.tsx"), "utf8");
  const adminMfaPageSource = await readFile(path.join(projectRoot, "src/pages/admin/AdminMfaPage.tsx"), "utf8");
  const adminAccountPageSource = await readFile(path.join(projectRoot, "src/pages/admin/AdminAccountPage.tsx"), "utf8");
  assert.doesNotMatch(adminMfaPageSource, /showSecret|admin-mfa-secret|\.secret\b/, "AdminMfaPage never displays or logs MFA secrets");
  assert.doesNotMatch(adminAccountPageSource, /showSecret|admin-mfa-secret|\.secret\b/, "AdminAccountPage never displays or logs MFA secrets");
  assert.doesNotMatch(adminAuthSource, /totp\.secret/, "AdminAuth never returns raw TOTP secret to UI state");
  assert.match(adminAuthSource, /resolvedFriendlyName/, "AdminAuth deduplicates TOTP friendly names during enrollment");
  assert.match(adminAuthSource, /verifiedTotp\.length < 2/, "AdminAuth prevents removing the last remaining verified MFA factor");

  // Homepage CTA destination validation & repair verification
  const hpBuilderUtils = await bundle(path.join(projectRoot, "src/cms/homepageBuilderUtils.ts"), path.join(outdir, "hpBuilderUtils.mjs"));
  assert.equal(hpBuilderUtils.isValidHomepageDestinationUrl("/.learn-more/iPhone"), false, "Rejects stray leading dot in destination URL");
  assert.equal(hpBuilderUtils.isValidHomepageDestinationUrl("learn-more/iphone"), false, "Rejects missing leading slash in destination URL");
  assert.equal(hpBuilderUtils.isValidHomepageDestinationUrl("/home view/home view"), false, "Rejects spaces in destination URL");
  assert.equal(hpBuilderUtils.isValidHomepageDestinationUrl("/learn-more/iphone"), true, "Accepts valid canonical Learn More route");
  assert.equal(hpBuilderUtils.normalizeHomepageDestinationUrl("/.learn-more/iPhone"), "/learn-more/iphone", "Repairs stray dot and casing on iPhone Learn More route");
  assert.equal(hpBuilderUtils.normalizeHomepageDestinationUrl("learn-more/iphone"), "/learn-more/iphone", "Adds missing leading slash on learn-more/iphone");
  const repairedNeo = hpBuilderUtils.repairHomepageCampaignActions({
    id: "custom-mac-neo",
    title: "\tMac Neo",
    primary: { label: "Buy", to: "/shop/buy-mac/macbook-neo" },
    secondary: { label: "Learn more", to: "/ipad/ipad-air" },
  });
  assert.equal(repairedNeo.title, "Mac Neo", "Trims control whitespace from Mac Neo title");
  assert.equal(repairedNeo.primary.to, "/shop/buy-mac/macbook-neo", "Preserves canonical MacBook Neo Buy route");
  assert.equal(repairedNeo.secondary.to, "/mac/macbook-neo", "Repairs mismatched Mac Neo Learn More route away from iPad Air");
  const repairedHomeView = hpBuilderUtils.repairHomepageCampaignActions({
    id: "custom-homeview",
    title: "Apple Home View",
    primary: { label: "Learn More", to: "/home view/home view" },
    secondary: { label: "Buy", to: "/store/buy-home view/home view" },
  });
  assert.equal(repairedHomeView.primary.to, "/learn-more/apple-home-view", "Repairs malformed Apple Home View Learn More route");
  assert.equal(repairedHomeView.secondary.to, "/shop/buy-home-view", "Repairs malformed Apple Home View Buy route to /shop/buy-home-view");

  // Phase 1–4: Dot-only buying gallery, card colour-dot removal, Brand New / UK Used isolation, Global Image Presentation & Apple Interactions
  const swipeGallerySrc = await readFile(path.join(projectRoot, "src/components/buy/SwipeableProductGallery.tsx"), "utf8");
  const buyPrimitivesSrc = await readFile(path.join(projectRoot, "src/components/buy/BuyPrimitives.tsx"), "utf8");
  const deviceCfgSrc = await readFile(path.join(projectRoot, "src/components/buy/AppleDeviceConfigurator.tsx"), "utf8");
  const genericBuySrc = await readFile(path.join(projectRoot, "src/components/buy/GenericBuyExperience.tsx"), "utf8");
  const pdpSrc = await readFile(path.join(projectRoot, "src/pages/ProductDetailsPage.tsx"), "utf8");
  assert.match(swipeGallerySrc, /showThumbnails\s*=\s*false/, "SwipeableProductGallery defaults showThumbnails to false (dot-only)");
  assert.match(buyPrimitivesSrc, /showThumbnails\s*=\s*false/, "BuyLayout uses dot-only pagination without thumbnail strip");
  assert.match(deviceCfgSrc, /showThumbnails=\{false\}/, "AppleDeviceConfigurator uses dot-only pagination without thumbnail strip");
  assert.match(genericBuySrc, /showThumbnails=\{false\}/, "GenericBuyExperience uses dot-only pagination without thumbnail strip");
  assert.match(pdpSrc, /showThumbnails=\{false\}/, "ProductDetailsPage uses dot-only pagination without thumbnail strip");

  for (const [relPath, forbiddenClass] of [
    ["src/components/shop/AppleShopExperience.tsx", "bsg-shop-swatch-dot"],
    ["src/components/store/mac/MacPageRenderer.tsx", "mac-swatch-dot"],
    ["src/components/store/ipad/IpadPageRenderer.tsx", "ipad-swatch-dot"],
    ["src/components/store/iphone/IphonePageRenderer.tsx", "iphone-swatch-dot"],
    ["src/components/store/watch/WatchPageRenderer.tsx", "watch-swatch-dot"],
    ["src/components/store/accessories/AccessoriesPageRenderer.tsx", "acc-bento-swatches"],
    ["src/components/store/StoreEditorialAndProductTiles.tsx", "store-recomm-swatch-dot"],
  ]) {
    const srcText = await readFile(path.join(projectRoot, relPath), "utf8");
    assert.ok(!srcText.includes(forbiddenClass), `${relPath} omits small product-card colour dot indicator (${forbiddenClass})`);
  }

  // Phase 2: Brand New / UK Used condition isolation unit tests
  const condIso = await bundle(path.join(projectRoot, "src/catalog/conditionIsolation.ts"), path.join(outdir, "condIso.mjs"));
  const brandNewMac = {
    id: "mac-bn-1",
    slug: "macbook-air-m4",
    name: "MacBook Air M4",
    brand: "Apple",
    category: "MacBooks",
    model: "MacBook Air M4",
    condition: "Brand New",
    price: 18500,
    stockQuantity: 5,
    stockStatus: "In Stock",
    storage: ["256GB", "512GB"],
    colors: ["Sky Blue", "Midnight"],
    images: [{ src: "/products/colors/macbook-air/sky-blue-open.webp", alt: "MacBook Air Sky Blue" }],
    colorImages: { "Sky Blue": "/products/colors/macbook-air/sky-blue-open.webp" },
    specifications: ["Apple M4 chip"],
    specs: ["Apple M4 chip"],
    tags: [],
  };
  assert.equal(condIso.getProductConditionLane(brandNewMac), "brand-new", "Brand New Mac classifies in brand-new lane");
  const ukDraft = condIso.buildIsolatedCounterpartDraft(brandNewMac, "uk-used", [brandNewMac]);
  assert.notEqual(ukDraft.id, brandNewMac.id, "Isolated UK Used counterpart gets a distinct product ID");
  assert.notEqual(ukDraft.slug, brandNewMac.slug, "Isolated UK Used counterpart gets a distinct slug");
  assert.equal(condIso.getProductConditionLane(ukDraft), "uk-used", "Counterpart classifies in uk-used lane");
  assert.equal(ukDraft.price, 0, "Counterpart starts with independent price (0) and never shares Brand New price");
  assert.equal(ukDraft.available, false, "Counterpart starts as private Draft until Admin sets price & publishes");
  assert.equal(ukDraft.images.length, 0, "Counterpart starts with empty isolated gallery");
  assert.deepEqual(ukDraft.colorImages, {}, "Counterpart starts with isolated colour-image map");
  ukDraft.price = 12000;
  ukDraft.stockQuantity = 2;
  assert.equal(brandNewMac.price, 18500, "Mutating UK Used counterpart never alters Brand New price");
  assert.equal(brandNewMac.stockQuantity, 5, "Mutating UK Used counterpart never alters Brand New stock");
  const foundCounterpart = condIso.findConditionCounterpart(brandNewMac, [brandNewMac, ukDraft]);
  assert.equal(foundCounterpart?.id, ukDraft.id, "Admin can cleanly find and switch between Brand New & UK Used counterparts");
  const gradedSpecs = condIso.withConditionGradingNote(["Apple M4 chip"], "Grade A clean chassis");
  assert.equal(condIso.getConditionGradingNote(gradedSpecs), "Grade A clean chassis", "Condition grading note round-trips cleanly");

  // Phase 3: Global Image Presentation engine unit tests
  const imgPres = await bundle(path.join(projectRoot, "src/cms/imagePresentation.ts"), path.join(outdir, "imgPres.mjs"));
  assert.equal(imgPres.sanitizeImagePresentationForStorage({ desktopScale: 100, mobileScale: 100 }), undefined, "Default-only presentation strips cleanly to undefined");
  assert.equal(imgPres.resolveImagePresentationStyle(undefined, { isMobile: false }), undefined, "Untouched presentation emits zero CSS overrides");
  const deskStyle = imgPres.resolveImagePresentationStyle(
    { desktopScale: 125, desktopWidthPct: 80, desktopMaxHeightPx: 420, mobileScale: 95, objectFit: "natural", aspectRatio: "16/9" },
    { isMobile: false }
  );
  const mobStyle = imgPres.resolveImagePresentationStyle(
    { desktopScale: 125, desktopWidthPct: 80, desktopMaxHeightPx: 420, mobileScale: 95, objectFit: "natural", aspectRatio: "16/9" },
    { isMobile: true }
  );
  assert.equal(deskStyle?.objectFit, "none", "Object-fit 'natural' maps cleanly to CSS 'none'");
  assert.equal(deskStyle?.width, "80%", "Desktop width % applied cleanly");
  assert.equal(deskStyle?.maxHeight, "420px", "Desktop maxHeight px applied cleanly");
  assert.equal(deskStyle?.aspectRatio, "16 / 9", "Aspect ratio applied cleanly");
  assert.match(String(deskStyle?.transform || ""), /scale\(1\.25\)/, "Desktop scale applied cleanly");
  assert.match(String(mobStyle?.transform || ""), /scale\(0\.95\)/, "Mobile scale applies independently from Desktop");

  // Phase 4: Apple-inspired interactions & reduced motion verification
  const appleIxCss = await readFile(path.join(projectRoot, "src/styles/apple-interactions.css"), "utf8");
  assert.match(appleIxCss, /@media \(prefers-reduced-motion: reduce\)/, "Interactions respect prefers-reduced-motion");
  assert.match(appleIxCss, /grid-template-rows:\s*0fr[\s\S]*grid-template-rows:\s*1fr/, "Smooth disclosure uses GPU-friendly grid-row transition");
  assert.match(appleIxCss, /:focus-visible/, "Keyboard focus rings preserved in white-and-gold");

  // Apple Home View Buy Route + Canonical Colour Normalization + Admin Pill Wrapping Tests
  const prodColorsMod = await bundle(path.join(projectRoot, "src/utils/productColors.ts"), path.join(outdir, "prodColors.mjs"));
  const varSelMod = await bundle(path.join(projectRoot, "src/utils/variantSelection.ts"), path.join(outdir, "varSel.mjs"));
  const hpBuilderMod = await bundle(path.join(projectRoot, "src/cms/homepageBuilderUtils.ts"), path.join(outdir, "hpBuilder.mjs"));

  assert.equal(prodColorsMod.normalizeDisplayColorName("blu"), "Blue", "'blu' normalizes to 'Blue'");
  assert.equal(prodColorsMod.normalizeDisplayColorName("BLU"), "Blue", "'BLU' normalizes to 'Blue'");
  assert.equal(prodColorsMod.normalizeDisplayColorName("natural titanium"), "Natural Titanium", "Official finish preserves proper capitalization");
  assert.equal(prodColorsMod.normalizeDisplayColorName("deep burgundy"), "Deep Burgundy", "Deep Burgundy preserves official finish name");
  assert.equal(prodColorsMod.normalizeDisplayColorName("space black"), "Space Black", "Space Black preserves official finish name");
  assert.equal(prodColorsMod.normalizeDisplayColorName("space grey"), "Space Gray", "Space Grey standardizes to Space Gray");
  assert.equal(prodColorsMod.normalizeDisplayColorName("product red"), "(PRODUCT)RED", "Product Red formats as (PRODUCT)RED");
  assert.equal(prodColorsMod.normalizeDisplayColorName("11-inch / blu / Wi-Fi"), "11-inch / Blue / Wi-Fi", "Compound colour labels normalize cleanly");
  assert.equal(prodColorsMod.resolveColorOption("blu").name, "Blue", "resolveColorOption returns full 'Blue' name");
  assert.equal(varSelMod.normalizeColorKey("blu"), "blue", "normalizeColorKey('blu') matches 'blue'");
  assert.equal(
    varSelMod.buildColorVariantId("iphone-13", "blu"),
    varSelMod.buildColorVariantId("iphone-13", "Blue"),
    "Gallery colorVariantId stays identical when normalizing 'blu' -> 'Blue'"
  );

  const repairedHv = hpBuilderMod.repairHomepageCampaignActions({
    id: "home-view-tile",
    title: "Apple Home View",
    primary: { label: "Learn More", to: "/home view/home view" },
    secondary: { label: "Buy", to: "/store/buy-home view/home view" },
  });
  assert.equal(repairedHv.primary.to, "/learn-more/apple-home-view", "Homepage Apple Home View Learn More stays at /learn-more/apple-home-view");
  assert.equal(repairedHv.secondary.to, "/shop/buy-home-view", "Homepage Apple Home View Buy routes to /shop/buy-home-view");

  const galleryCss = await readFile(path.join(projectRoot, "src/styles/admin-buy-gallery.css"), "utf8");
  assert.match(galleryCss, /\.buy-gallery-finish-bar\s*\{[^}]*flex-wrap:\s*wrap/i, "Admin colour pills wrap instead of crushing text");
  assert.match(galleryCss, /\.buy-gallery-finish-pill\s*\{[^}]*flex-shrink:\s*0/i, "Admin colour pills never shrink horizontally");
  const actionCfgSrc = await readFile(path.join(projectRoot, "src/components/admin/AdminActionButtonsConfigurator.tsx"), "utf8");
  assert.ok(actionCfgSrc.includes('"/shop/buy-home-view"'), "Admin Product Buy Page dropdown includes Apple Home View (/shop/buy-home-view)");
  assert.ok(!/<select[\s\S]{0,160}value=""/.test(actionCfgSrc), "No Admin Action Button <select> hardcodes value=\"\" (controlled to active destination)");

  const actionCfgMod = await bundle(path.join(projectRoot, "src/components/admin/AdminActionButtonsConfigurator.tsx"), path.join(outdir, "actionCfg.mjs"));
  const sampleBuyProducts = [
    { id: "p-mac", slug: "macbook-air", name: "MacBook Air", category: "MacBooks", mainWebsiteSection: "Mac", archived: false },
    { id: "p-iph", slug: "iphone-18-pro", name: "iPhone 18 Pro", category: "iPhones", mainWebsiteSection: "iPhone", archived: false },
    { id: "p-ipd", slug: "ipad-air", name: "iPad Air", category: "iPads", mainWebsiteSection: "iPad", archived: false },
    { id: "p-wat", slug: "apple-watch-ultra-4", name: "Apple Watch Ultra 4", category: "Apple Watches", mainWebsiteSection: "Watch", archived: false },
    { id: "p-arch", slug: "archived-item", name: "Archived Item", category: "iPhones", mainWebsiteSection: "iPhone", archived: true },
  ];
  const buyDests = actionCfgMod.buildProductBuyDestinations(sampleBuyProducts);
  assert.equal(buyDests[0].value, "/shop/buy-home-view", "Apple Home View is registered in the unified product buy destinations structure");
  assert.equal(actionCfgMod.resolveMatchingDropdownValue("/shop/buy-home-view", buyDests), "/shop/buy-home-view", "Apple Home View route selects cleanly in dropdown");
  assert.equal(actionCfgMod.resolveMatchingDropdownValue("/shop/buy-home-view/", buyDests), "/shop/buy-home-view", "Trailing slash still matches Apple Home View option");
  assert.equal(actionCfgMod.resolveMatchingDropdownValue("/shop/buy-mac/macbook-air", buyDests), "/shop/buy-mac/macbook-air", "Mac buy destination matches cleanly");
  assert.equal(actionCfgMod.resolveMatchingDropdownValue("/shop/buy-iphone/iphone-18-pro", buyDests), "/shop/buy-iphone/iphone-18-pro", "iPhone buy destination matches cleanly");
  assert.equal(actionCfgMod.resolveMatchingDropdownValue("/shop/buy-ipad/ipad-air", buyDests), "/shop/buy-ipad/ipad-air", "iPad buy destination matches cleanly");
  assert.equal(actionCfgMod.resolveMatchingDropdownValue("/shop/buy-watch/apple-watch-ultra-4", buyDests), "/shop/buy-watch/apple-watch-ultra-4", "Watch buy destination matches cleanly");
  assert.ok(!buyDests.some((d) => d.id === "p-arch"), "Archived products are excluded from Product Buy dropdown");

  // Critical Admin-to-Storefront Publishing, Image Presentation & Cross-Origin Sync Regression Tests
  const cmsRepoMod = await bundle(path.join(projectRoot, "src/cms/supabaseCmsRepository.ts"), path.join(outdir, "cmsRepo.mjs"));
  const testSupaImg = "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/product-images/media/storefront/test-publish-verify.webp";
  const testSupaImg2 = "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/product-images/media/storefront/test-publish-mobile.webp";

  const normSec = cmsRepoMod.normalizeStorePageSection(
    {
      id: "section-custom-banner-1",
      type: "promotional-image",
      heading: "Accra Flagship Promo",
      desktopImage: testSupaImg,
      mobileImage: testSupaImg2,
      imagePresentation: { desktopScale: 120, mobileScale: 90, objectFit: "cover", desktopOffsetY: -10 },
      visible: true,
      order: 3,
    },
    3
  );
  assert.equal(normSec.desktopImage, testSupaImg, "normalizeStorePageSection preserves desktopImage");
  assert.equal(normSec.mobileImage, testSupaImg2, "normalizeStorePageSection preserves mobileImage");
  assert.deepEqual(
    normSec.imagePresentation,
    { desktopScale: 120, mobileScale: 90, objectFit: "cover", desktopOffsetY: -10 },
    "normalizeStorePageSection preserves imagePresentation (no longer strips scale/fit/position)"
  );

  const mergedStore = cmsRepoMod.mergeMainStoreWithDefaults({
    storeDesignVersion: 3,
    heroConfig: {
      titleLead: "Store",
      tagline: "Original Apple & curated tech across Ghana.",
      emblemImage: testSupaImg,
      emblemAlt: "Custom Store Emblem",
      emblemPresentation: { desktopScale: 115, objectFit: "contain" },
      supportLabel: "Chat on WhatsApp",
      supportUrl: "/contact",
      showroomLabel: "Visit Dome Pillar 2",
      showroomUrl: "/contact",
    },
    productFamilies: [
      {
        id: "iphone",
        name: "iPhone",
        image: testSupaImg,
        alt: "Custom iPhone Family",
        imagePresentation: { desktopScale: 110 },
        path: "/iphone",
      },
    ],
    latestCards: [
      {
        id: "iphone-duo",
        productSlug: "iphone-duo",
        eyebrow: "NEW",
        name: "iPhone Duo",
        statement: "Foldable flagship.",
        image: testSupaImg,
        alt: "Custom iPhone Duo",
        imagePresentation: { desktopScale: 112, objectFit: "cover" },
        learnMorePath: "/iphone/iphone-duo",
        actionPath: "/shop/buy-iphone/iphone-duo",
      },
    ],
    differenceItems: [
      {
        id: "diff-1",
        kind: "tall",
        title: "Trade In",
        image: testSupaImg,
        alt: "Trade In Banner",
        imagePresentation: { desktopScale: 108, objectFit: "cover" },
        destination: "/sell-or-trade",
      },
    ],
    sections: [normSec],
  });
  assert.equal(mergedStore.heroConfig?.emblemImage, testSupaImg, "mergeMainStoreWithDefaults preserves published hero emblem URL");
  assert.equal(mergedStore.productFamilies[0]?.image, testSupaImg, "mergeMainStoreWithDefaults preserves published productFamilies image");
  assert.equal(mergedStore.latestCards[0]?.image, testSupaImg, "mergeMainStoreWithDefaults preserves published latestCards image");
  assert.equal(mergedStore.differenceItems?.[0]?.imagePresentation?.desktopScale, 108, "mergeMainStoreWithDefaults preserves differenceItems imagePresentation");
  assert.equal(
    mergedStore.sections?.find((s) => s.id === "section-custom-banner-1")?.imagePresentation?.desktopScale,
    120,
    "mergeMainStoreWithDefaults preserves section imagePresentation"
  );

  // Media Library in-use protection across Main Store + Category Pages + Homepage Custom Sections
  const storeUsages = cmsRepoMod.getMediaAssetUsages(
    {
      id: "media-test-1",
      title: "Test Storefront Asset",
      filename: "test-publish-verify.webp",
      url: testSupaImg,
      mimeType: "image/webp",
      category: "storefront",
      alt: "Test",
      createdAt: "",
      updatedAt: "",
    },
    { heroes: [], tiles: [], serviceFlyers: [], customSections: [{ id: "cs-1", title: "Home Promo", image: testSupaImg }] },
    {},
    null,
    {
      mainStore: mergedStore,
      iphonePage: cmsRepoMod.mergeIphonePageWithDefaults({
        iphoneDesignVersion: 1,
        heroGallery: { autoplayMs: 6500, slides: [{ id: "s1", title: "iPhone Slide", image: testSupaImg, alt: "Slide", visible: true, order: 0 }] },
      }),
    }
  );
  assert.ok(storeUsages.some((u) => u.location.includes("Main Store (/store)")), "In-use protection detects Main Store (/store) images");
  assert.ok(storeUsages.some((u) => u.location.includes("iPhone Page (/iphone)")), "In-use protection detects Category Page images");
  assert.ok(storeUsages.some((u) => u.location.includes("Homepage Custom Section")), "In-use protection detects Homepage Custom Section images");

  // Source-level architecture invariants for Storefront & CMS publishing reliability
  const storefrontMgrSrc = await readFile(path.join(projectRoot, "src/pages/admin/AdminStorefrontManager.tsx"), "utf8");
  for (const updater of [
    "updateStorefront(departments)",
    "updateMainStore(mainStoreConfig)",
    "updateMacPage(macPageConfig)",
    "updateIpadPage(ipadPageConfig)",
    "updateIphonePage(iphonePageConfig)",
    "updateWatchPage(watchPageConfig)",
    "updateAirpodsPage(airpodsPageConfig)",
    "updateAccessoriesPage(accessoriesPageConfig)",
    "updateShopExperience(shopExperienceConfig)",
  ]) {
    assert.ok(storefrontMgrSrc.includes(updater), `AdminStorefrontManager handleSaveStorefront includes ${updater}`);
  }
  assert.ok(storefrontMgrSrc.includes('data-testid="main-store-subtab-publish-live-btn"'), "Main Store sub-tabs expose dedicated Publish Live button");
  assert.ok(storefrontMgrSrc.includes('data-testid="main-store-subtab-save-draft-btn"'), "Main Store sub-tabs expose dedicated Save Draft button");

  const secBuilderSrc = await readFile(path.join(projectRoot, "src/components/admin/StorePageSectionBuilder.tsx"), "utf8");
  assert.ok(secBuilderSrc.includes('targetBuiltIn === "store-intro"'), "StorePageSectionBuilder syncs store-intro edits to heroConfig");
  assert.ok(secBuilderSrc.includes("builtin-shelf-images-guide-"), "StorePageSectionBuilder replaces dead image fields on built-in shelves with live card overview");

  const supaLibSrc = await readFile(path.join(projectRoot, "src/lib/supabase.ts"), "utf8");
  assert.ok(supaLibSrc.includes('cache: "no-store"'), "Supabase client disables stale HTTP cache on /rest/v1/ reads");
  const cmsCtxSrc = await readFile(path.join(projectRoot, "src/cms/CmsContext.tsx"), "utf8");
  assert.ok(cmsCtxSrc.includes("fetchAllPublicStorefrontSlices"), "CmsProvider batches all 9 storefront_content keys into one Supabase query");
  assert.ok(cmsCtxSrc.includes("visibilitychange"), "CmsProvider revalidates published CMS on tab visibility change across origins");
  assert.ok(cmsCtxSrc.includes("postgres_changes"), "CmsProvider subscribes to Supabase Realtime published CMS changes");

  for (const rendererFile of [
    "src/components/store/StoreHeroIntro.tsx",
    "src/components/store/StoreProductFamilyStrip.tsx",
    "src/components/store/StoreLatestCarousel.tsx",
    "src/components/store/StoreEditorialAndProductTiles.tsx",
    "src/components/store/StoreDifferenceCards.tsx",
    "src/components/store/StoreHelpCards.tsx",
    "src/components/store/StoreCategoryCards.tsx",
  ]) {
    const rSrc = await readFile(path.join(projectRoot, rendererFile), "utf8");
    assert.ok(rSrc.includes("resolveImagePresentationStyle"), `${rendererFile} applies resolveImagePresentationStyle`);
  }

  // Storefront carousels & shelves on /store display live catalogue pricing (and Out of Stock / Contact for Price when unavailable).
  // The HOMEPAGE is the only price-free surface.
  const storeLatestSrc = await readFile(path.join(projectRoot, "src/components/store/StoreLatestCarousel.tsx"), "utf8");
  assert.ok(storeLatestSrc.includes("store-vibrant-card-price"), "Store 'The latest.' carousel renders live catalogue price labels");
  assert.ok(storeLatestSrc.includes("store-vibrant-card-footer-price"), "Store 'The latest.' carousel includes price footer slot");
  assert.ok(!storeLatestSrc.includes("hidePrice"), "Store 'Featured picks.' carousel displays live prices on StoreWhiteProductTile");
  const storeTilesSrc = await readFile(path.join(projectRoot, "src/components/store/StoreEditorialAndProductTiles.tsx"), "utf8");
  assert.ok(storeTilesSrc.includes("resolveStorefrontCardPrice") && storeTilesSrc.includes("store-tile-price"), "StoreWhiteProductTile renders availability-aware catalogue prices");
  const homepageRendererSrc = await readFile(path.join(projectRoot, "src/components/homepage/HomepageSectionRenderer.tsx"), "utf8");
  assert.ok(
    !homepageRendererSrc.includes('const hidePrice = mode === "devices"') &&
      !homepageRendererSrc.includes("resolveStorefrontCardPrice") &&
      homepageRendererSrc.includes("resolveHomepageAvailabilityLabel") &&
      homepageRendererSrc.includes("modular-shelf-availability"),
    "Modular homepage product carousels are price-free and keep price-free availability labels (homepage-only; see test-homepage-price-hiding.mjs)"
  );
  const homePagePricingSrc = await readFile(path.join(projectRoot, "src/pages/HomePage.tsx"), "utf8");
  assert.ok(
    !homePagePricingSrc.includes("resolveStorefrontCardPrice") &&
      homePagePricingSrc.includes("resolveHomepageAvailabilityLabel") &&
      homePagePricingSrc.includes('data-testid="home-campaign-availability"'),
    "Homepage product heroes and tiles are price-free and keep price-free availability labels"
  );

  // Homepage Preview (iframe-free, CSP-safe) & Campaign Destination Selection verification
  const btnCfgMod = await bundle(
    path.join(projectRoot, "src/components/admin/AdminActionButtonsConfigurator.tsx"),
    path.join(outdir, "btnCfgMod.mjs")
  );
  const buyOpts = btnCfgMod.buildProductBuyDestinations([]);
  assert.ok(
    buyOpts.some((o) => o.value === "/shop/buy-home-view"),
    "Product Buy Page destinations register Apple Home View (/shop/buy-home-view)"
  );
  for (const variant of [
    "/shop/buy-home-view",
    "/shop/buy-home-view/",
    "/SHOP/BUY-HOME-VIEW",
    "/shop/buy-home-view?from=homepage",
    "/buy-home-view",
    "/shop/home-view",
    "https://buyandsellgh.com/shop/buy-home-view",
  ]) {
    assert.equal(
      btnCfgMod.resolveMatchingDropdownValue(variant, buyOpts),
      "/shop/buy-home-view",
      `resolveMatchingDropdownValue matches Apple Home View variant: ${variant}`
    );
  }
  const btnCfgSrc = await readFile(
    path.join(projectRoot, "src/components/admin/AdminActionButtonsConfigurator.tsx"),
    "utf8"
  );
  assert.ok(
    !btnCfgSrc.includes('to: "/shop/buy-home-view"'),
    "SHOP_DESTINATIONS does not duplicate /shop/buy-home-view so Product Buy Page is the sole selected dropdown"
  );
  assert.ok(
    btnCfgSrc.includes("buildPublicTestHref") && btnCfgSrc.includes("Test Secondary"),
    "AdminActionButtonsConfigurator exposes public-origin Test Primary and Test Secondary links"
  );

  const hpMgrSrc = await readFile(path.join(projectRoot, "src/pages/admin/AdminHomepageManager.tsx"), "utf8");
  const hpPreviewPageSrc = await readFile(path.join(projectRoot, "src/pages/admin/AdminHomepagePreviewPage.tsx"), "utf8");
  const hpPreviewStorageSrc = await readFile(path.join(projectRoot, "src/cms/homepagePreviewStorage.ts"), "utf8");
  const hpPreviewFrameSrc = await readFile(path.join(projectRoot, "src/components/admin/HomepagePreviewFrame.tsx"), "utf8");
  assert.ok(!hpMgrSrc.includes("<iframe"), "AdminHomepageManager renders HomepagePreviewFrame directly without CSP-blocked <iframe>");
  assert.ok(!hpPreviewPageSrc.includes("<iframe"), "AdminHomepagePreviewPage renders HomepagePreviewFrame directly without CSP-blocked <iframe>");
  assert.ok(hpMgrSrc.includes("<HomepagePreviewFrame"), "AdminHomepageManager uses HomepagePreviewFrame for live unsaved preview");
  assert.ok(
    hpPreviewStorageSrc.includes("window.sessionStorage.setItem") &&
      hpPreviewStorageSrc.includes("window.localStorage.setItem"),
    "homepagePreviewStorage persists preview snapshot across both sessionStorage and localStorage for Open Full Tab"
  );
  assert.ok(
    hpPreviewFrameSrc.includes("getPublicOrigin") && hpPreviewFrameSrc.includes("PreviewErrorBoundary"),
    "HomepagePreviewFrame isolates Admin preview links to public origin and wraps preview in an ErrorBoundary"
  );

  // Apple Home View Shopping & Safe Purchase Policy unit tests
  const hvPolicy = await bundle(
    path.join(projectRoot, "src/catalog/homeViewPurchasePolicy.ts"),
    path.join(outdir, "hvPolicy.mjs")
  );
  const hvAirPodsPro3 = {
    id: "ap3-1",
    slug: "airpods-pro-3",
    name: "AirPods Pro 3",
    brand: "Apple",
    category: "AirPods",
    model: "AirPods Pro 3",
    condition: "Brand New",
    price: 3600,
    priceOnRequest: false,
    stockQuantity: 10,
    stockStatus: "In Stock",
    available: true,
    archived: false,
    storage: ["USB-C MagSafe Charging Case"],
    colors: ["White"],
    images: [{ src: "/products/airpods-pro-3.webp", alt: "AirPods Pro 3" }],
    variants: [
      { id: "v-ap3", title: "AirPods Pro 3", price: 3600, stockQuantity: 10, stockStatus: "In Stock", available: true },
    ],
    tags: ["purchase-action:buy"],
  };
  const hvAirPodsState = hvPolicy.resolveHomeViewProductPurchaseState(hvAirPodsPro3);
  assert.equal(hvAirPodsState.mode, "quick-add", "Single-option in-stock AirPods Pro 3 allows safe direct Add to Bag");
  assert.equal(hvAirPodsState.buyRoute, "/shop/buy-airpods/airpods-pro-3", "AirPods Pro 3 maps to canonical buy route");
  assert.equal(hvAirPodsState.condition.label, "Brand New", "AirPods Pro 3 shows Brand New condition");

  const hvIpadProUkUsed = {
    id: "ipad-pro-uk",
    slug: "ipad-pro",
    name: "iPad Pro",
    brand: "Apple",
    category: "iPads",
    model: "iPad Pro",
    condition: "Excellent",
    price: 13800,
    priceOnRequest: false,
    stockQuantity: 2,
    stockStatus: "Low Stock",
    available: true,
    archived: false,
    storage: ["256GB", "512GB"],
    colors: ["Silver", "Space Black"],
    images: [{ src: "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/product-images/ipad-pro-verified.jpg", alt: "iPad Pro" }],
    variants: [
      { id: "v-ip-256", title: "iPad Pro 256GB", storage: "256GB", price: 13800, stockQuantity: 2, stockStatus: "Low Stock", available: true },
    ],
    tags: ["purchase-action:buy"],
  };
  const hvIpadProState = hvPolicy.resolveHomeViewProductPurchaseState(hvIpadProUkUsed);
  assert.equal(hvIpadProState.mode, "configure", "Multi-storage/colour iPad Pro requires configurator instead of blind Quick Add");
  assert.equal(hvIpadProState.condition.label, "UK Used · Excellent", "iPad Pro truthfully displays UK Used · Excellent");
  assert.equal(hvIpadProState.buyRoute, "/shop/buy-ipad/ipad-pro", "iPad Pro maps to canonical iPad buy route");

  const hvIpadAir = {
    id: "ipad-air-bn",
    slug: "ipad-air",
    name: "iPad Air",
    brand: "Apple",
    category: "iPads",
    model: "iPad Air",
    condition: "Brand New",
    price: 15000,
    priceOnRequest: false,
    stockQuantity: 10,
    stockStatus: "In Stock",
    available: true,
    archived: false,
    storage: [],
    colors: [],
    images: [{ src: "/products/campaigns/ipad-air-blue.webp", alt: "iPad Air" }],
    variants: [],
    tags: ["purchase-action:buy"],
  };
  const hvIpadAirState = hvPolicy.resolveHomeViewProductPurchaseState(hvIpadAir);
  assert.equal(hvIpadAirState.mode, "configure", "iPad Air with 4 gallery finishes routes to Choose Options & Buy configurator");

  const hvMacMiniPor = {
    id: "mac-mini-por",
    slug: "mac-mini",
    name: "Mac mini",
    brand: "Apple",
    category: "MacBooks",
    model: "Mac mini",
    condition: "To Confirm",
    price: 20000,
    priceOnRequest: true,
    stockQuantity: 5,
    stockStatus: "In Stock",
    available: true,
    archived: false,
    storage: [],
    colors: [],
    images: [{ src: "/products/mac-mini.webp", alt: "Mac mini" }],
    variants: [],
    tags: ["purchase-action:view-pricing"],
  };
  const hvMacMiniState = hvPolicy.resolveHomeViewProductPurchaseState(hvMacMiniPor);
  assert.equal(hvMacMiniState.mode, "reserve", "Price-on-Request Mac mini uses Reserve mode, never immediate Add to Bag");
  assert.equal(hvMacMiniState.condition.tone, "confirm", "Unconfirmed condition is never mislabeled as Brand New");

  const hvOutOfStock = {
    ...hvAirPodsPro3,
    id: "magsafe-oos",
    slug: "apple-magsafe-charger",
    name: "Apple MagSafe Charger",
    category: "Accessories",
    condition: "To Confirm",
    stockQuantity: 0,
    stockStatus: "Out of Stock",
  };
  const hvOosState = hvPolicy.resolveHomeViewProductPurchaseState(hvOutOfStock);
  assert.equal(hvOosState.mode, "reserve", "Out-of-stock MagSafe Charger cannot be added to bag");
  assert.equal(hvOosState.inStock, false, "Out-of-stock MagSafe Charger reports inStock=false");

  assert.equal(hvPolicy.isDedicatedSmartHomeProduct({ name: "HomePod (2nd gen)", slug: "homepod-2", category: "Accessories", tags: [] }), true, "HomePod recognized as dedicated smart-home hardware");
  assert.equal(hvPolicy.isDedicatedSmartHomeProduct({ name: "Apple TV 4K", slug: "apple-tv-4k", category: "Accessories", tags: [] }), true, "Apple TV 4K recognized as dedicated smart-home hardware");
  assert.equal(hvPolicy.isDedicatedSmartHomeProduct({ name: "iPhone 16 Pro", slug: "iphone-16-pro", category: "iPhones", tags: [] }), false, "iPhone 16 Pro is NOT misclassified as dedicated smart-home hardware");

  const adminShopEditorSrc = await readFile(path.join(projectRoot, "src/components/admin/AdminShopExperienceEditor.tsx"), "utf8");
  assert.ok(adminShopEditorSrc.includes("home-view-move-up-"), "Admin Home View CMS supports moving products up");
  assert.ok(adminShopEditorSrc.includes("home-view-move-down-"), "Admin Home View CMS supports moving products down");
  assert.ok(adminShopEditorSrc.includes("home-view-toggle-dedicated"), "Admin Home View CMS supports toggling Dedicated section visibility");
  assert.ok(adminShopEditorSrc.includes("getPublicOrigin()"), "Admin Home View CMS uses public origin for storefront preview links");

  // --- Global Admin Image Background & Visual Blending Controls tests ---
  {
    const imgBgPres = await bundle(path.join(projectRoot, "src/cms/imagePresentation.ts"), path.join(outdir, "imagePresentationBg.mjs"));
    const heroBgTransform = await bundle(path.join(projectRoot, "src/cms/heroImageTransform.ts"), path.join(outdir, "heroImageTransformBg.mjs"));

    assert.equal(imgBgPres.normalizeHexColor("#F5F5F7"), "#f5f5f7", "Normalizes 6-digit HEX colours");
    assert.equal(imgBgPres.normalizeHexColor("fff"), "#ffffff", "Expands 3-digit HEX colours cleanly");
    assert.equal(imgBgPres.normalizeHexColor("url(evil)"), undefined, "Rejects unsafe non-HEX colour inputs");
    assert.equal(imgBgPres.sanitizeCssGradient("linear-gradient(180deg, #f5f5f7 0%, #ffffff 100%)"), "linear-gradient(180deg, #f5f5f7 0%, #ffffff 100%)", "Accepts valid CSS linear-gradient");
    assert.equal(imgBgPres.sanitizeCssGradient("linear-gradient(url(javascript:alert(1)))"), undefined, "Rejects unsafe gradient CSS injection");

    assert.equal(imgBgPres.resolveImageFrameStyle(undefined, { isMobile: false }), undefined, "Untouched images receive undefined frame style (zero visual regression)");
    assert.equal(imgBgPres.resolveImageFrameStyle({ backgroundMode: "inherit" }, { isMobile: false }), undefined, "Inherit mode emits undefined frame style");
    assert.equal(imgBgPres.sanitizeImagePresentationForStorage({ desktopScale: 100, backgroundMode: "inherit" }), undefined, "Default-only presentation strips to undefined");

    const themeFrame = imgBgPres.resolveImageFrameStyle({ backgroundMode: "theme", themeBackground: "warm-cream", backgroundPaddingPx: 16, framePosition: "bottom-right" }, { isMobile: false });
    assert.equal(themeFrame.backgroundColor, "#fbf8ef", "Website Theme mode resolves Buy & Sell GH Warm Gold hex");
    assert.equal(themeFrame.padding, "16px", "Background padding resolves in px");
    assert.equal(themeFrame.justifyContent, "flex-end", "Frame position bottom-right aligns horizontally to flex-end");
    assert.equal(themeFrame.alignItems, "flex-end", "Frame position bottom-right aligns vertically to flex-end");

    const whiteFrame = imgBgPres.resolveImageFrameStyle({ backgroundMode: "white" }, { isMobile: false });
    assert.equal(whiteFrame.backgroundColor, "#ffffff", "White mode applies #ffffff");
    const transparentFrame = imgBgPres.resolveImageFrameStyle({ backgroundMode: "transparent" }, { isMobile: false });
    assert.equal(transparentFrame.backgroundColor, "transparent", "Transparent mode applies transparent frame");
    const gradientFrame = imgBgPres.resolveImageFrameStyle({ backgroundMode: "gradient", backgroundGradient: "linear-gradient(135deg, #fbf8ef 0%, #f3e7c4 100%)" }, { isMobile: false });
    assert.equal(gradientFrame.backgroundImage, "linear-gradient(135deg, #fbf8ef 0%, #f3e7c4 100%)", "Gradient mode applies CSS gradient");

    // Independent Desktop vs Mobile background settings (including explicit mobile inherit override!)
    const splitDesktopMobile = imgBgPres.sanitizeImagePresentationForStorage({
      backgroundMode: "custom",
      backgroundColor: "#1d1d1f",
      backgroundPaddingPx: 20,
      mobileBackgroundMode: "inherit",
      mobileBackgroundPaddingPx: 8,
      mobileFramePosition: "top",
    });
    assert.equal(splitDesktopMobile.backgroundMode, "custom", "Desktop custom mode persisted");
    assert.equal(splitDesktopMobile.mobileBackgroundMode, "inherit", "Explicit mobile inherit override persisted when desktop is custom");
    const desktopSplitFrame = imgBgPres.resolveImageFrameStyle(splitDesktopMobile, { isMobile: false });
    const mobileSplitFrame = imgBgPres.resolveImageFrameStyle(splitDesktopMobile, { isMobile: true });
    assert.equal(desktopSplitFrame.backgroundColor, "#1d1d1f", "Desktop gets custom #1d1d1f frame");
    assert.equal(desktopSplitFrame.padding, "20px", "Desktop gets 20px padding");
    assert.equal(mobileSplitFrame.backgroundColor, undefined, "Mobile explicitly inheriting section bg omits custom backgroundColor");
    assert.equal(mobileSplitFrame.padding, "8px", "Mobile gets independent 8px padding");
    assert.equal(mobileSplitFrame.alignItems, "flex-start", "Mobile gets independent top alignment");

    // Critical persistence fix check: sanitizeHeroImageTransformForStorage preserves ALL ImagePresentationConfig fields
    const heroSanitized = heroBgTransform.sanitizeHeroImageTransformForStorage({
      desktopScale: 100,
      backgroundMode: "custom",
      backgroundColor: "#f5f5f7",
      backgroundPaddingPx: 12,
      framePosition: "bottom",
      mobileBackgroundMode: "white",
    });
    assert.ok(heroSanitized, "Hero sanitizer preserves background-only customizations even when scale=100%");
    assert.equal(heroSanitized.backgroundColor, "#f5f5f7", "Hero sanitizer preserves desktop backgroundColor");
    assert.equal(heroSanitized.mobileBackgroundMode, "white", "Hero sanitizer preserves independent mobileBackgroundMode");

    const resolvedHero = heroBgTransform.resolveHeroImagePresentationStyle({
      transform: heroSanitized,
      isMobile: false,
      mediaFit: "contain",
    });
    assert.equal(resolvedHero.hasCustomFrameBackground, true, "resolveHeroImagePresentationStyle flags custom frame background");
    assert.equal(resolvedHero.frameStyle.backgroundColor, "#f5f5f7", "resolveHeroImagePresentationStyle returns independent frameStyle");

    const copiedHero = heroBgTransform.copyDesktopToMobileHeroTransform(heroSanitized);
    assert.equal(copiedHero.mobileBackgroundMode, "custom", "Copy Desktop -> Mobile copies backgroundMode");
    assert.equal(copiedHero.mobileBackgroundColor, "#f5f5f7", "Copy Desktop -> Mobile copies backgroundColor");
    assert.equal(copiedHero.mobileBackgroundPaddingPx, 12, "Copy Desktop -> Mobile copies backgroundPaddingPx");
  }

  // --- Complete 6-Category Image Editing CMS tests ---
  {
    const samplePres = {
      desktopScale: 112,
      mobileScale: 96,
      backgroundMode: "custom",
      backgroundColor: "#f3e7c4",
      backgroundPaddingPx: 14,
      objectFit: "contain",
    };
    const supaCatImg = "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/product-images/media/storefront/six-cat-verify.webp";

    const macMerged = cmsRepoMod.mergeMacPageWithDefaults({
      macDesignVersion: 3,
      chapterNavItems: [{ id: "ch-macbook-air", label: "MacBook Air", image: supaCatImg, alt: "Mac nav", to: "/shop/buy-mac", visible: true, order: 0, imagePresentation: samplePres }],
      helpMeChoose: { heading: "Help", description: "Desc", ctaLabel: "Start", image: supaCatImg, alt: "Help img", imagePresentation: samplePres },
    });
    assert.equal(macMerged.chapterNavItems[0].image, supaCatImg, "Mac merge preserves chapterNavItems custom image");
    assert.deepEqual(macMerged.chapterNavItems[0].imagePresentation, samplePres, "Mac merge preserves chapterNavItems imagePresentation");
    assert.deepEqual(macMerged.helpMeChoose.imagePresentation, samplePres, "Mac merge preserves helpMeChoose imagePresentation");

    const ipadMerged = cmsRepoMod.mergeIpadPageWithDefaults({
      ipadDesignVersion: 1,
      chapterNavItems: [{ id: "ipad-nav-pro", label: "iPad Pro", image: supaCatImg, alt: "iPad nav", to: "/shop/buy-ipad", visible: true, order: 0, imagePresentation: samplePres }],
    });
    assert.equal(ipadMerged.chapterNavItems[0].image, supaCatImg, "iPad merge preserves chapterNavItems custom image");
    assert.deepEqual(ipadMerged.chapterNavItems[0].imagePresentation, samplePres, "iPad merge preserves chapterNavItems imagePresentation");

    const iphoneMerged = cmsRepoMod.mergeIphonePageWithDefaults({
      iphoneDesignVersion: 1,
      chapterNavItems: [{ id: "iph-nav-17", label: "iPhone 17", image: supaCatImg, alt: "iPhone nav", to: "/shop/buy-iphone", visible: true, order: 0, imagePresentation: samplePres }],
    });
    assert.equal(iphoneMerged.chapterNavItems[0].image, supaCatImg, "iPhone merge preserves chapterNavItems custom image");
    assert.deepEqual(iphoneMerged.chapterNavItems[0].imagePresentation, samplePres, "iPhone merge preserves chapterNavItems imagePresentation");

    const watchMerged = cmsRepoMod.mergeWatchPageWithDefaults({
      watchDesignVersion: 1,
      essentialsBanner: { heading: "Bands", description: "Desc", ctaLabel: "Shop", ctaTo: "/accessories", image: supaCatImg, alt: "Bands", imagePresentation: samplePres },
    });
    assert.equal(watchMerged.essentialsBanner.image, supaCatImg, "Watch merge preserves essentialsBanner custom image");
    assert.deepEqual(watchMerged.essentialsBanner.imagePresentation, samplePres, "Watch merge preserves essentialsBanner imagePresentation");

    const airpodsMerged = cmsRepoMod.mergeAirpodsPageWithDefaults({
      airpodsDesignVersion: 1,
      chapterNavItems: [{ id: "nav-airpods-4", label: "AirPods 4", image: supaCatImg, alt: "AirPods nav", to: "/shop/buy-airpods", visible: true, order: 0, imagePresentation: samplePres }],
      assuranceBanner: { eyebrow: "Verified", heading: "Original", description: "Desc", ctaLabel: "Shop", ctaTo: "/shop/buy-airpods", image: supaCatImg, alt: "Assurance", imagePresentation: samplePres },
    });
    assert.equal(airpodsMerged.chapterNavItems[0].image, supaCatImg, "AirPods merge preserves chapterNavItems custom image");
    assert.deepEqual(airpodsMerged.chapterNavItems[0].imagePresentation, samplePres, "AirPods merge preserves chapterNavItems imagePresentation");
    assert.deepEqual(airpodsMerged.assuranceBanner.imagePresentation, samplePres, "AirPods merge preserves assuranceBanner imagePresentation");

    const accMerged = cmsRepoMod.mergeAccessoriesPageWithDefaults({
      accessoriesDesignVersion: 1,
      categoryNavItems: [{ id: "cat-iphone", label: "iPhone", image: supaCatImg, alt: "Acc cat", to: "#top-picks-bento", visible: true, order: 0, imagePresentation: samplePres }],
    });
    assert.equal(accMerged.categoryNavItems[0].image, supaCatImg, "Accessories merge preserves categoryNavItems custom image");
    assert.deepEqual(accMerged.categoryNavItems[0].imagePresentation, samplePres, "Accessories merge preserves categoryNavItems imagePresentation");

    // Verify Media Library In-Use protection detects newly editable images in ALL 6 category slices
    const probeAsset = {
      id: "media-six-cat-probe",
      title: "Six Cat Probe",
      filename: "six-cat-verify.webp",
      url: supaCatImg,
      mimeType: "image/webp",
      category: "storefront",
      createdAt: "2026-12-07T00:00:00.000Z",
      updatedAt: "2026-12-07T00:00:00.000Z",
    };
    const sixCatUsages = cmsRepoMod.getMediaAssetUsages(probeAsset, null, null, null, {
      macPage: macMerged,
      ipadPage: ipadMerged,
      iphonePage: iphoneMerged,
      watchPage: watchMerged,
      airpodsPage: airpodsMerged,
      accessoriesPage: accMerged,
    });
    for (const label of [
      "Mac Page (/mac)",
      "iPad Page (/ipad)",
      "iPhone Page (/iphone)",
      "Apple Watch Page (/watch)",
      "AirPods Page (/airpods)",
      "Accessories Page (/accessories)",
    ]) {
      assert.ok(
        sixCatUsages.some((u) => u.location.includes(label)),
        `Media Library In-Use protection detects images used in ${label}`
      );
    }

    // Architectural completeness guard across all 6 Admin editors & public renderers
    const sixCatFiles = [
      ["src/components/admin/MacPageAdminEditor.tsx", "AdminImagePresentationControls", "mac-chapter-"],
      ["src/components/admin/IpadPageAdminEditor.tsx", "AdminImagePresentationControls", "ipad-chapter-"],
      ["src/components/admin/IphonePageAdminEditor.tsx", "ImageFieldControl", "iphone-chapter-"],
      ["src/components/admin/WatchPageAdminEditor.tsx", "ImageFieldControl", "watch-custom-"],
      ["src/components/admin/AirpodsPageAdminEditor.tsx", "ImageFieldControl", "airpods-chapter-"],
      ["src/components/admin/AccessoriesPageAdminEditor.tsx", "ImageFieldControl", "acc-cat-"],
    ];
    for (const [relPath, controlName, slotPrefix] of sixCatFiles) {
      const src = await readFile(path.join(projectRoot, relPath), "utf8");
      assert.ok(src.includes(controlName), `${relPath} uses ${controlName}`);
      assert.ok(src.includes(slotPrefix), `${relPath} exposes slot prefix ${slotPrefix}`);
    }
    for (const rendererPath of [
      "src/components/store/mac/MacPageRenderer.tsx",
      "src/components/store/ipad/IpadPageRenderer.tsx",
      "src/components/store/iphone/IphonePageRenderer.tsx",
      "src/components/store/watch/WatchPageRenderer.tsx",
      "src/components/store/airpods/AirpodsPageRenderer.tsx",
      "src/components/store/accessories/AccessoriesPageRenderer.tsx",
    ]) {
      const src = await readFile(path.join(projectRoot, rendererPath), "utf8");
      assert.ok(src.includes("resolveImageFrameStyle"), `${rendererPath} applies resolveImageFrameStyle`);
      assert.ok(src.includes("resolveImagePresentationStyle"), `${rendererPath} applies resolveImagePresentationStyle`);
    }
  }

  await testWordBreaksAndResponsive(projectRoot);
  await testPromotionsSystem(projectRoot, bundle, outdir);
  await testSimplifiedPromotionsAndBundles(projectRoot, bundle, outdir);
  if (process.env.BUYSELL_SKIP_LIVE_SUPABASE_TESTS === "1") {
    console.log("Skipped the live Supabase promotions integration test by explicit safe-test setting.");
  } else {
    await testLivePublishingAndRealtimePromotions(projectRoot, bundle, outdir);
  }
  await testPs5PromotionAndPdpPolish(projectRoot);
  await testPromotionsEditorAndAdminText(projectRoot, bundle, outdir);
  await testCompletePromotionsAdminAndTiers(projectRoot, bundle, outdir);
  if (process.env.BUYSELL_SKIP_LIVE_SUPABASE_TESTS === "1") {
    console.log("Skipped the live product catalogue Supabase test by explicit safe-test setting.");
  } else {
    await testProductDraftAndPublishWorkflow();
  }
  if (process.env.BUYSELL_SKIP_LIVE_SUPABASE_TESTS === "1") {
    console.log("Skipped the live Others catalogue Supabase test by explicit safe-test setting.");
  } else {
    await testOthersMarketplace();
  }
  await testImageBackgroundMatching(projectRoot, bundle, outdir);
  await testLearnMoreAndColourSystem(projectRoot, bundle, outdir);
  await testOrderTradeInSystem(projectRoot, bundle, outdir);
  await testOrderInventoryReservation(projectRoot);
  await testShopModelSelection(projectRoot, bundle, outdir, productEditor);
  await testUkUsedMarketplace(projectRoot, bundle, outdir);
  await testAdminColourSimUpgrade({ projectRoot, bundle, outdir });
  await testUkUsedMediaAndAllIphoneSim({ projectRoot, bundle, outdir });
  await testIphoneAppleSimCompatibility({ projectRoot, bundle, outdir });
  await testIphoneOutOfStockUi({ projectRoot, bundle, outdir });
  await testUkUsedSyncAndMediaDeletion({ projectRoot, bundle, outdir });
  await testCampaignBannerTradeInAndServices();
  await testHomepagePriceHiding();
  await testPhase1SecurityRemediation(projectRoot, bundle, outdir);
  await testServiceRequestLifecycle(projectRoot, process.env.BUYSELL_LOCAL_MIGRATION_025_CANDIDATE, bundle, outdir);

  console.log("All tests passed");
} finally {
  await rm(outdir, { recursive: true, force: true });
}
