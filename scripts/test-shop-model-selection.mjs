import assert from "node:assert/strict";
import path from "node:path";
import { readFile } from "node:fs/promises";

export async function testShopModelSelection(projectRoot, bundle, outdir, productEditor) {
  const conditionIsolation = await bundle(
    path.join(projectRoot, "src/catalog/conditionIsolation.ts"),
    path.join(outdir, "conditionIsolation.mjs")
  );
  const shopClassification = await bundle(
    path.join(projectRoot, "src/catalog/shopClassification.ts"),
    path.join(outdir, "shopClassification.mjs")
  );
  const familyMembership = await bundle(
    path.join(projectRoot, "src/catalog/productFamilyMembership.ts"),
    path.join(outdir, "productFamilyMembership.mjs")
  );
  const conditionLanes = await bundle(
    path.join(projectRoot, "src/catalog/variantConditionLane.ts"),
    path.join(outdir, "variantConditionLane.mjs")
  );
  const variantSelection = await bundle(
    path.join(projectRoot, "src/utils/variantSelection.ts"),
    path.join(outdir, "variantSelection.mjs")
  );
  const orderSelectionValidation = await bundle(
    path.join(projectRoot, "src/orders/orderSelectionValidation.ts"),
    path.join(outdir, "orderSelectionValidation.mjs")
  );
  const cartOperations = await bundle(
    path.join(projectRoot, "src/context/cartOperations.ts"),
    path.join(outdir, "cartOperations-lane.mjs")
  );
  const orderTypes = await bundle(
    path.join(projectRoot, "src/types/order.ts"),
    path.join(outdir, "orderTypes-lane.mjs")
  );

  const baseProduct = {
    id: "iphone-15-128-brand-new",
    slug: "iphone-15-128-brand-new",
    name: "iPhone 15 128GB",
    brand: "Apple",
    category: "iPhones",
    mainWebsiteSection: "iPhone",
    model: "iPhone 15",
    condition: "Brand New",
    price: 8500,
    priceOnRequest: false,
    available: true,
    archived: false,
    stockQuantity: 3,
    stockStatus: "In Stock",
    storage: ["128GB"],
    colors: ["Black"],
    defaultColor: "Black",
    images: [{ src: "/products/story/iphone-15.webp", alt: "iPhone 15" }],
    variants: [],
  };
  const iphone15BrandNew = {
    ...baseProduct,
    tags: familyMembership.withProductFamilyMembership(["inventory:brand-new"], "iPhone 15"),
  };
  const iphone15BrandNew256 = {
    ...baseProduct,
    id: "iphone-15-256-brand-new",
    slug: "iphone-15-256-brand-new",
    name: "iPhone 15 256GB",
    price: 9200,
    storage: ["256GB"],
    tags: iphone15BrandNew.tags,
  };
  const iphone15UkUsed = {
    ...baseProduct,
    id: "iphone-15-uk-used",
    slug: "iphone-15-uk-used",
    name: "iPhone 15 (UK Used)",
    condition: "UK Used",
    tags: familyMembership.withProductFamilyMembership(["inventory:uk-used"], "iPhone 15"),
  };

  const mixedLaneParent = {
    ...baseProduct,
    id: "baseline-to-confirm-mixed-lanes",
    slug: "baseline-to-confirm-mixed-lanes",
    name: "Baseline mixed-condition model",
    condition: "To Confirm",
    stockQuantity: 0,
    stockStatus: "Out of Stock",
    price: 99999,
    variants: [
      { id: "baseline-brand-new-256", productId: "baseline-to-confirm-mixed-lanes", condition: "Brand New", storage: "256GB", finish: "Black", price: 1000, stockQuantity: 2, stockStatus: "In Stock", available: true, position: 1 },
      { id: "baseline-used-128", productId: "baseline-to-confirm-mixed-lanes", condition: "Very Good", storage: "128GB", finish: "Black", price: 650, stockQuantity: 1, stockStatus: "In Stock", available: true, position: 2 },
      { id: "baseline-used-zero", productId: "baseline-to-confirm-mixed-lanes", condition: "Excellent", storage: "256GB", finish: "Silver", price: 750, stockQuantity: 0, stockStatus: "Out of Stock", available: true, position: 3 },
      { id: "baseline-used-unavailable", productId: "baseline-to-confirm-mixed-lanes", condition: "UK Used", storage: "512GB", finish: "Gold", price: 600, stockQuantity: 3, stockStatus: "In Stock", available: false, position: 4 },
      { id: "baseline-unresolved", productId: "baseline-to-confirm-mixed-lanes", condition: "To Confirm", storage: "1TB", finish: "Blue", price: 500, stockQuantity: 4, stockStatus: "In Stock", available: true, position: 5 },
      { id: "baseline-unknown", productId: "baseline-to-confirm-mixed-lanes", condition: "Unknown", storage: "2TB", finish: "Purple", price: 400, stockQuantity: 5, stockStatus: "In Stock", available: true, position: 6 },
      { id: "baseline-unpriced", productId: "baseline-to-confirm-mixed-lanes", condition: "Brand New", storage: "128GB", finish: "White", price: 0, stockQuantity: 3, stockStatus: "In Stock", available: true, position: 7 },
    ],
  };
  const brandNewLaneView = conditionLanes.buildConditionLaneProduct(mixedLaneParent, "brand-new");
  const usedLaneView = conditionLanes.buildConditionLaneProduct(mixedLaneParent, "uk-used");
  assert.ok(brandNewLaneView && usedLaneView, "A To Confirm parent with actual Brand New and used variants appears in both condition lanes");
  assert.equal(mixedLaneParent.condition, "To Confirm", "Building storefront lane views never changes the saved parent condition");
  assert.equal(brandNewLaneView.price, 1000, "Brand New starting price comes only from purchasable Brand New variants");
  assert.equal(usedLaneView.price, 650, "UK Used starting price comes only from purchasable used variants");
  assert.deepEqual(brandNewLaneView.variants.map((variant) => variant.id), ["baseline-brand-new-256"], "Brand New listing excludes all used, unresolved, unknown, unpriced and unavailable variants");
  assert.deepEqual(usedLaneView.variants.map((variant) => variant.id), ["baseline-used-128"], "UK Used listing excludes Brand New and every non-purchasable or unresolved variant");
  assert.deepEqual(brandNewLaneView.storage, ["256GB"], "Brand New storage options are lane-specific");
  assert.deepEqual(usedLaneView.storage, ["128GB"], "UK Used storage options are lane-specific");
  assert.equal(conditionLanes.getVariantConditionLane("To Confirm"), null, "To Confirm variants do not enter either lane");
  assert.equal(conditionLanes.getVariantConditionLane("unknown"), null, "Unknown variant conditions do not enter either lane");

  const wrongLaneResolution = variantSelection.resolveProductSelection(mixedLaneParent, {
    variantId: "baseline-used-128",
    storage: "128GB",
    finish: "Black",
    conditionLane: "brand-new",
    condition: "Very Good",
  });
  assert.equal(wrongLaneResolution.purchasable, false, "A used variant ID is rejected in the Brand New lane");
  assert.equal(wrongLaneResolution.reason, "variant_mismatch", "Wrong-lane IDs report a configuration mismatch");
  const staleVariantResolution = variantSelection.resolveProductSelection(mixedLaneParent, {
    variantId: "removed-variant-id",
    storage: "256GB",
    conditionLane: "brand-new",
  });
  assert.equal(staleVariantResolution.purchasable, false, "A missing explicit variant ID cannot fall back to another matching storage");
  const mismatchedVariantResolution = variantSelection.resolveProductSelection(mixedLaneParent, {
    variantId: "baseline-brand-new-256",
    storage: "512GB",
    conditionLane: "brand-new",
  });
  assert.equal(mismatchedVariantResolution.purchasable, false, "A storage mismatch rejects the supplied exact variant ID");
  const invalidStockResolution = variantSelection.resolveProductSelection(mixedLaneParent, {
    variantId: "baseline-used-zero",
    storage: "256GB",
    finish: "Silver",
    conditionLane: "uk-used",
    condition: "Excellent",
  });
  assert.equal(invalidStockResolution.purchasable, false, "Zero-stock variants cannot be purchased");

  const simProduct = { ...mixedLaneParent, condition: "To Confirm" };
  const simVariant = {
    ...mixedLaneParent.variants[0],
    appleModelIdentifier: "Axxxx",
    regionOfSale: "US",
    simConfiguration: "esim-only",
  };
  const simLine = {
    productId: simProduct.id,
    productSlug: simProduct.slug,
    selectedStorage: "256GB",
    selectedColour: "Black",
    quantity: 1,
    variantId: simVariant.id,
    specifications: {
      conditionLane: "brand-new",
      condition: "Brand New",
      storage: "256GB",
      finish: "Black",
      appleModelIdentifier: "Axxxx",
      regionOfSale: "US",
      simConfiguration: "esim-only",
    },
  };
  const simProductRecord = {
    id: simProduct.id,
    slug: simProduct.slug,
    available: true,
    archived: false,
    stockStatus: "In Stock",
    stockQuantity: 2,
  };
  const simVariantRecord = {
    id: simVariant.id,
    productId: simVariant.productId,
    condition: simVariant.condition,
    storage: simVariant.storage,
    finish: simVariant.finish,
    appleModelIdentifier: simVariant.appleModelIdentifier,
    regionOfSale: simVariant.regionOfSale,
    simConfiguration: simVariant.simConfiguration,
    price: simVariant.price,
    stockStatus: simVariant.stockStatus,
    stockQuantity: simVariant.stockQuantity,
    available: simVariant.available,
  };
  assert.doesNotThrow(() => orderSelectionValidation.assertOrderLineMatchesCatalog(simLine, simProductRecord, simVariantRecord, true), "A recorded matching SIM configuration validates");
  assert.throws(
    () => orderSelectionValidation.assertOrderLineMatchesCatalog(simLine, simProductRecord, { ...simVariantRecord, simConfiguration: "nano-sim-esim" }, true),
    /does not match the recorded variant/,
    "A client-submitted SIM configuration must match the exact recorded variant",
  );
  assert.throws(
    () => orderSelectionValidation.assertOrderLineMatchesCatalog({ ...simLine, variantId: "stale-variant" }, simProductRecord, null, true),
    /no longer exists/,
    "An invalid variant ID cannot fall back to another product configuration",
  );
  assert.throws(
    () => orderSelectionValidation.assertOrderLineMatchesCatalog({ ...simLine, specifications: { ...simLine.specifications, conditionLane: "uk-used" } }, simProductRecord, simVariantRecord, true),
    /does not belong to this storefront condition/,
    "An exact Brand New variant cannot be ordered through the UK Used lane",
  );

  const wrongLaneCart = cartOperations.addCartItem([], mixedLaneParent, "128GB", "Black", 1,
    mixedLaneParent.variants[1], undefined, { conditionLane: "brand-new", condition: "Very Good", finish: "Black" });
  assert.equal(wrongLaneCart.length, 0, "Wrong-lane variant IDs cannot enter the cart");
  const validLaneCart = cartOperations.addCartItem([], mixedLaneParent, "128GB", "Black", 1,
    mixedLaneParent.variants[1], undefined, { conditionLane: "uk-used", condition: "Very Good", finish: "Black" });
  assert.equal(validLaneCart.length, 1, "A valid variant can enter its matching lane cart");
  assert.equal(validLaneCart[0].conditionLane, "uk-used", "Cart retains the selected inventory lane");
  assert.equal(validLaneCart[0].selectedCondition, "Very Good", "Cart retains the exact recorded variant condition");
  const orderItems = orderTypes.cartItemsToOrderItems(validLaneCart);
  assert.equal(orderItems[0].condition, "Very Good", "Order request condition comes from the selected variant");
  assert.equal(orderItems[0].specifications?.conditionLane, "uk-used", "Order request specifications preserve the selected lane");
  assert.equal(orderItems[0].specifications?.selectedCondition, "Very Good", "Order request specifications preserve the exact selected condition");

  assert.equal(shopClassification.isUkUsedProduct(iphone15BrandNew), false, "Explicit Brand New condition and lane override the older-iPhone fallback");
  assert.equal(shopClassification.getEffectiveCondition(iphone15BrandNew), "Brand New", "Product display preserves an older model's confirmed Brand New condition");
  assert.equal(shopClassification.isUkUsedProduct({ ...iphone15BrandNew, tags: ["inventory:uk-used"] }), false, "The recorded Brand New condition overrides a stale UK Used lane tag");
  assert.equal(shopClassification.isUkUsedProduct({ ...iphone15UkUsed, tags: ["inventory:brand-new"] }), true, "A recorded used condition overrides a stale Brand New lane tag");
  assert.equal(shopClassification.isUkUsedProduct(iphone15UkUsed), true, "An older listing explicitly marked UK Used remains in the used lane");
  assert.equal(shopClassification.getEffectiveCondition(iphone15UkUsed), "UK Used", "UK Used condition remains visible on the used listing");
  for (const usedGrade of ["UK Used", "Excellent", "Very Good"]) {
    assert.equal(conditionIsolation.getProductConditionLane({ ...iphone15BrandNew, condition: usedGrade }), "uk-used", `${usedGrade} belongs to the UK Used inventory lane`);
  }

  assert.equal(
    conditionIsolation.getCounterpartLaneForConditionChange(iphone15BrandNew, "UK Used", "brand-new"),
    "uk-used",
    "A saved Brand New product changing to a used grade requests a separate UK Used counterpart"
  );
  assert.equal(
    conditionIsolation.getCounterpartLaneForConditionChange(iphone15UkUsed, "Brand New", "uk-used"),
    "brand-new",
    "A saved UK Used product changing to Brand New requests a separate Brand New counterpart"
  );
  assert.equal(
    conditionIsolation.getCounterpartLaneForConditionChange({ ...iphone15UkUsed, condition: "Excellent" }, "Very Good", "uk-used"),
    null,
    "Excellent to Very Good remains an in-record edit within the UK Used lane"
  );
  const gradedUsedProduct = {
    ...iphone15UkUsed,
    condition: "Excellent",
    price: 7200,
    stockQuantity: 2,
    images: [{ id: "uk-used-photo", src: "/uk-used/iphone-15.webp", alt: "UK Used iPhone 15" }],
    colorImages: { Black: "/uk-used/iphone-15-black.webp" },
    variants: [{ id: "uk-used-variant", productId: iphone15UkUsed.id, condition: "Excellent", price: 7200, stockQuantity: 2 }],
  };
  const gradeEditForm = productEditor.productToForm(gradedUsedProduct);
  gradeEditForm.condition = "Very Good";
  const gradeEditedProduct = productEditor.formToProduct(gradeEditForm, [gradedUsedProduct]);
  assert.equal(gradeEditedProduct.id, gradedUsedProduct.id, "A UK Used grade edit retains the saved product ID");
  assert.equal(gradeEditedProduct.condition, "Very Good", "A UK Used grade edit saves the selected grade");
  assert.deepEqual(gradeEditedProduct.images, gradedUsedProduct.images, "A UK Used grade edit preserves its existing image assignments");
  assert.deepEqual(gradeEditedProduct.colorImages, gradedUsedProduct.colorImages, "A UK Used grade edit preserves its colour-image assignments");
  assert.deepEqual(gradeEditedProduct.variants, gradedUsedProduct.variants, "A UK Used grade edit preserves existing variants");
  assert.equal(gradeEditedProduct.price, gradedUsedProduct.price, "A UK Used grade edit preserves the existing price");
  assert.equal(gradeEditedProduct.stockQuantity, gradedUsedProduct.stockQuantity, "A UK Used grade edit preserves the existing stock");

  const formerlyUsedForm = productEditor.productToForm(iphone15UkUsed);
  const brandNewOlderPhoneForm = {
    ...formerlyUsedForm,
    id: "iphone-15-new-counterpart",
    slug: "iphone-15-128-brand-new-counterpart",
    condition: "Brand New",
    inventoryLane: "brand-new",
    images: [],
    colorImages: {},
    variants: [],
    price: "0",
    stockQuantity: "0",
  };
  const newBrandNewOlderPhone = productEditor.formToProduct(
    brandNewOlderPhoneForm,
    [iphone15UkUsed]
  );
  assert.equal(newBrandNewOlderPhone.condition, "Brand New", "A new unsaved older iPhone can be created as Brand New when that is its actual condition");
  assert.ok(newBrandNewOlderPhone.tags.includes("inventory:brand-new"), "A new Brand New listing receives the Brand New lane tag");
  assert.equal(newBrandNewOlderPhone.tags.includes("inventory:uk-used"), false, "A new Brand New listing does not inherit a UK Used lane tag");
  const newUkUsedForm = {
    ...productEditor.productToForm(iphone15BrandNew),
    id: "iphone-15-new-unsaved-used",
    slug: "iphone-15-new-unsaved-used",
    condition: "UK Used",
    inventoryLane: "uk-used",
  };
  assert.equal(productEditor.formToProduct(newUkUsedForm, [iphone15BrandNew]).condition, "UK Used", "An unsaved product can still be intentionally prepared in the UK Used lane");

  const brandNewBeforeCounterpart = structuredClone(iphone15BrandNew);
  const ukUsedCounterpart = conditionIsolation.buildIsolatedCounterpartDraft(
    iphone15BrandNew,
    "uk-used",
    [iphone15BrandNew, iphone15UkUsed]
  );
  assert.notEqual(ukUsedCounterpart.id, iphone15BrandNew.id, "Brand New to UK Used counterpart receives a separate ID");
  assert.notEqual(ukUsedCounterpart.slug, iphone15BrandNew.slug, "Brand New to UK Used counterpart receives a separate slug");
  assert.equal(ukUsedCounterpart.condition, "UK Used", "Brand New to UK Used counterpart starts with the UK Used condition");
  assert.equal(ukUsedCounterpart.available, false, "Counterpart draft is unpublished");
  assert.equal(ukUsedCounterpart.archived, false, "Counterpart draft is not archived");
  assert.deepEqual(ukUsedCounterpart.images, [], "Counterpart draft never inherits the source image array");
  assert.equal(ukUsedCounterpart.primaryImageIndex, 0, "Counterpart draft has no inherited primary image selection");
  assert.equal(ukUsedCounterpart.thumbnail, undefined, "Counterpart draft has no inherited thumbnail");
  assert.deepEqual(ukUsedCounterpart.colorImages, {}, "Counterpart draft never inherits colour-image assignments");
  assert.deepEqual(ukUsedCounterpart.variants, [], "Counterpart draft never inherits product variants");
  assert.equal(ukUsedCounterpart.price, 0, "Counterpart draft never inherits the source price");
  assert.equal(ukUsedCounterpart.stockQuantity, 0, "Counterpart draft never inherits source stock");
  assert.equal(ukUsedCounterpart.stockStatus, "Out of Stock", "A zero-stock counterpart is not labelled as in stock");
  assert.deepEqual(iphone15BrandNew, brandNewBeforeCounterpart, "Creating a counterpart draft leaves the original Brand New object unchanged");

  const retrySource = {
    ...baseProduct,
    id: "macbook-air-phase2-source",
    slug: "macbook-air-phase2-source",
    name: "MacBook Air Phase 2 Fixture",
    category: "MacBooks",
    mainWebsiteSection: "Mac",
    model: "MacBook Air Phase 2 Fixture",
    condition: "Brand New",
    price: 18000,
    stockQuantity: 4,
    tags: ["inventory:brand-new"],
    images: [{ id: "source-photo", src: "/brand-new-only.webp", alt: "Brand New photo" }],
    primaryImageIndex: 0,
    colorImages: { Silver: "/brand-new-silver.webp" },
    variants: [{ id: "source-variant", productId: "macbook-air-phase2-source", condition: "Brand New", price: 18000, stockQuantity: 4 }],
  };
  const retrySourceBefore = structuredClone(retrySource);
  let firstAttemptId = "";
  await assert.rejects(
    conditionIsolation.saveIsolatedCounterpartDraft(retrySource, "uk-used", [retrySource], async (draft) => {
      firstAttemptId = draft.id;
      throw new Error("Mocked draft save failure");
    }),
    /Mocked draft save failure/,
    "A failed counterpart save reports the actual persistence failure"
  );
  assert.deepEqual(retrySource, retrySourceBefore, "A failed counterpart save leaves its original product unchanged");
  let retryAttemptId = "";
  const retryResult = await conditionIsolation.saveIsolatedCounterpartDraft(
    retrySource,
    "uk-used",
    [retrySource],
    async (draft) => { retryAttemptId = draft.id; return draft; }
  );
  assert.equal(retryResult.created, true, "A retry can create the independent counterpart draft");
  assert.equal(retryAttemptId, firstAttemptId, "A retry after a failed or uncertain save reuses the same upsert ID");
  assert.equal(retryResult.product.condition, "UK Used", "A requested UK Used target receives its correct condition");
  assert.equal(retryResult.product.available, false, "A saved counterpart remains an unpublished draft");
  assert.deepEqual(retryResult.product.images, [], "A saved counterpart has no copied images");
  assert.deepEqual(retryResult.product.colorImages, {}, "A saved counterpart has no copied colour assignments");
  assert.deepEqual(retryResult.product.variants, [], "A saved counterpart has no copied variants");
  assert.equal(retryResult.product.price, 0, "A saved counterpart has no inherited price");
  assert.equal(retryResult.product.stockQuantity, 0, "A saved counterpart has no inherited stock");
  let duplicateSaveCalled = false;
  const duplicateResult = await conditionIsolation.saveIsolatedCounterpartDraft(
    retrySource,
    "uk-used",
    [retrySource, retryResult.product],
    async (draft) => { duplicateSaveCalled = true; return draft; }
  );
  assert.equal(duplicateResult.created, false, "An existing counterpart is returned rather than creating a duplicate");
  assert.equal(duplicateSaveCalled, false, "An existing counterpart does not trigger another product save");
  const excellentResult = await conditionIsolation.saveIsolatedCounterpartDraft(
    retrySource,
    "uk-used",
    [retrySource],
    async (draft) => draft,
    "Excellent"
  );
  assert.equal(excellentResult.product.condition, "Excellent", "An explicitly selected UK Used grade is retained on a new counterpart draft");

  const usedBeforeCounterpart = structuredClone(iphone15UkUsed);
  const brandNewCounterpart = conditionIsolation.buildIsolatedCounterpartDraft(
    iphone15UkUsed,
    "brand-new",
    [iphone15BrandNew, iphone15UkUsed]
  );
  assert.equal(brandNewCounterpart.condition, "Brand New", "UK Used to Brand New counterpart starts with the Brand New condition");
  assert.equal(brandNewCounterpart.available, false, "Reverse-direction counterpart also starts unpublished");
  assert.deepEqual(brandNewCounterpart.images, [], "Reverse-direction counterpart starts with an independent empty image array");
  assert.deepEqual(brandNewCounterpart.colorImages, {}, "Reverse-direction counterpart starts with an independent colour map");
  assert.deepEqual(brandNewCounterpart.variants, [], "Reverse-direction counterpart has no copied variants");
  assert.equal(brandNewCounterpart.price, 0, "Reverse-direction counterpart starts at zero price");
  assert.equal(brandNewCounterpart.stockQuantity, 0, "Reverse-direction counterpart starts at zero stock");
  assert.deepEqual(iphone15UkUsed, usedBeforeCounterpart, "Creating a Brand New counterpart leaves the original UK Used object unchanged");

  const repeatedCounterpartAttempt = conditionIsolation.buildIsolatedCounterpartDraft(
    iphone15BrandNew,
    "uk-used",
    [iphone15BrandNew, iphone15UkUsed]
  );
  assert.equal(repeatedCounterpartAttempt.id, ukUsedCounterpart.id, "Repeated attempts for the same source/lane reuse a stable counterpart ID");
  assert.equal(repeatedCounterpartAttempt.slug, ukUsedCounterpart.slug, "Repeated attempts for the same source/lane reuse a stable counterpart slug");
  assert.equal(
    conditionIsolation.findConditionCounterpart(iphone15BrandNew, [iphone15BrandNew, ukUsedCounterpart])?.id,
    ukUsedCounterpart.id,
    "A saved counterpart can be found and opened instead of creating a duplicate"
  );

  const unconfirmedOlderPhone = { ...baseProduct, condition: "To Confirm", tags: [] };
  assert.equal(shopClassification.isUkUsedProduct(unconfirmedOlderPhone), true, "The legacy age fallback remains for unconfirmed older iPhones");
  assert.equal(shopClassification.getEffectiveCondition(unconfirmedOlderPhone), "UK Used", "Unconfirmed older iPhones retain the legacy review lane");
  assert.equal(conditionIsolation.getProductConditionLane(unconfirmedOlderPhone), "uk-used", "To Confirm older iPhones retain their existing legacy lane without rewriting the condition field");
  assert.equal(conditionIsolation.getProductConditionLane({ ...unconfirmedOlderPhone, tags: ["inventory:brand-new"] }), "brand-new", "An explicit legacy Brand New lane tag remains authoritative for To Confirm records");

  const groups = shopClassification.buildShopFamilyGroups(
    [iphone15BrandNew, iphone15BrandNew256, iphone15UkUsed],
    "iphone"
  );
  const brandNewFamily = groups.find((group) => group.id === "catalog-family:iphone-15");
  assert.ok(brandNewFamily, "The explicit Brand New iPhone 15 family is available for model-first selection");
  assert.deepEqual(
    brandNewFamily.products.map((product) => product.id).sort(),
    [iphone15BrandNew.id, iphone15BrandNew256.id].sort(),
    "Matching Brand New family names group only Brand New catalogue records"
  );
  assert.ok(
    groups.some((group) => group.products.some((product) => product.id === iphone15UkUsed.id) && group.eyebrow === "UK USED"),
    "The UK Used iPhone 15 remains a separate family from the Brand New model selector"
  );

  const shopSource = await readFile(path.join(projectRoot, "src/components/shop/AppleShopExperience.tsx"), "utf8");
  assert.match(shopSource, /Step 2 · Choose Model/, "The public family card opens a model-first selector");
  assert.match(shopSource, /data-testid=\{`shop-tray-model-\$\{prod\.slug\}`\}/, "Each real catalogue model receives a selectable model tile");
  const adminSource = await readFile(path.join(projectRoot, "src/pages/admin/AdminProductManager.tsx"), "utf8");
  assert.doesNotMatch(adminSource, /isIphoneUkUsedGeneration/, "Admin family assignment does not block confirmed Brand New older iPhones by age alone");
  assert.match(adminSource, /getCounterpartLaneForConditionChange\(existing, form\.condition, form\.inventoryLane\)/, "Both save paths block an existing product from crossing condition lanes");
  assert.match(adminSource, /const handleSaveDraft = async \(\) => \{[\s\S]*?if \(blockSavedCrossLaneChange\(editing\)\) return;/, "Saving an existing listing stops before persistence if its condition would cross lanes");
  assert.match(adminSource, /const handlePublishLive = async \(\) => \{[\s\S]*?if \(blockSavedCrossLaneChange\(editing\)\) return;/, "Publishing an existing listing stops before persistence if its condition would cross lanes");
  assert.match(adminSource, /const changeCondition = \(nextCondition: Product\["condition"\]\)[\s\S]*?onRequestCounterpart\(crossLane, nextCondition\)[\s\S]*?setForm\(\{ \.\.\.form, condition: nextCondition, inventoryLane: nextLane \}\)/, "Cross-lane condition edits request a counterpart before changing the saved form");
  assert.match(adminSource, /data-testid="admin-condition-isolation-bar"[\s\S]*?data-testid="admin-counterpart-confirmation"[\s\S]*?Keep Existing Listing[\s\S]*?Create \$\{pendingCounterpartRequest\.targetLane/, "Admin presents an explicit confirmation with a cancel action before counterpart creation");
  assert.match(adminSource, /const result = await saveIsolatedCounterpartDraft\([\s\S]*?setMessage\(`Saved a separate/, "Counterpart success is shown only after the draft save succeeds");
  assert.match(adminSource, /Could not create the counterpart draft:/, "Failed counterpart creation reports an error without a success message");
  assert.match(adminSource, /creatingCounterpartRef\.current/, "Repeated clicks are locked while counterpart creation is in progress");
  assert.match(adminSource, /onClick=\{\(\) => changeLane\("brand-new"\)\}[\s\S]*?onClick=\{\(\) => changeLane\("uk-used"\)\}/, "New unsaved products retain both condition-lane choices");
  assert.match(adminSource, /data-testid="admin-confirm-create-counterpart-btn"/, "Admin exposes the intentional Create Counterpart Draft action");
  assert.match(adminSource, /onClick=\{\(\) => \{\s*setPendingCounterpartRequest\(null\);\s*setActionError\(""\);\s*\}\}/, "Cancelling counterpart creation only dismisses the request and does not save or mutate the original");
  assert.match(adminSource, /key=\{img\.id \|\|/, "Product gallery cards use stable image identities as React keys");
  assert.doesNotMatch(adminSource, /removeProductImage\(/, "Removing a product image assignment does not delete its Storage asset");
  assert.match(adminSource, /Condition for new variant/, "Admin requires an explicit independent condition when creating a variant");
  assert.match(adminSource, /variant\.condition === condition/, "Admin checks duplicate configurations within condition, allowing matching specs across lanes");
  assert.match(adminSource, /aria-label=\{`\$\{variant\.title\} condition`\}/, "Admin can inspect and edit each saved variant condition independently");
  assert.match(adminSource, /if \(specsChanged \|\| conditionChanged\)/, "A condition-only variant edit saves only the selected variant row");

  const productRepositorySource = await readFile(path.join(projectRoot, "src/catalog/supabaseProductRepository.ts"), "utf8");
  assert.match(productRepositorySource, /export const upsertProduct = async \(product: Product\) => \{\s*await assertAdminAal2\(\);/, "Counterpart drafts use the existing AAL2-protected product repository");
  const configuratorSource = await readFile(path.join(projectRoot, "src/components/buy/AppleDeviceConfigurator.tsx"), "utf8");
  assert.match(configuratorSource, /searchParams\.get\("lane"\)/, "The selected storefront lane reaches the configurator through its route");
  assert.match(configuratorSource, /conditionLane: activeLane/, "Configured price and cart insertion both enforce the active lane");
  assert.match(configuratorSource, /const variants = availableVariants;[\s\S]*?combinationExists: false/, "A lane with no purchasable variants cannot fall back to a parent product configuration");
  const cartSource = await readFile(path.join(projectRoot, "src/context/CartContext.tsx"), "utf8");
  assert.match(cartSource, /conditionLane,[\s\S]*?variantId: variant\?\.id/, "Cart resolution receives the lane and exact selected variant ID");
  assert.match(cartSource, /!resolution\.purchasable \|\| !resolution\.variant/, "Saved stale or unavailable lane variants are removed during catalogue reconciliation");

  console.log("Shop model selection and Brand New/UK Used separation tests passed.");
}
