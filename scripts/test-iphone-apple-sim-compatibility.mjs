import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Exhaustive Apple Official Support 118569 / 108044 / 108898 / 109317 / 123879
 * iPhone SIM Compatibility, Regional Hardware Separation, Storage Pricing,
 * Configurator Filtering, Cart, Checkout & Order Snapshot Verification Suite.
 */
export async function testIphoneAppleSimCompatibility({ projectRoot, bundle, outdir }) {
  console.log("Running Apple Official iPhone SIM & Regional Hardware Compatibility tests...");

  const [
    iphoneSimMod,
    hardwareMetaMod,
    pricingMod,
    cartOpsMod,
    orderTypesMod,
    orderValidationMod,
  ] = await Promise.all([
    bundle(
      path.join(projectRoot, "src/catalog/iphoneSimCompatibility.ts"),
      path.join(outdir, "iphoneSimApple.mjs")
    ),
    bundle(
      path.join(projectRoot, "src/catalog/variantHardwareMetadata.ts"),
      path.join(outdir, "variantHardwareMetadataApple.mjs")
    ),
    bundle(
      path.join(projectRoot, "src/utils/productPricing.ts"),
      path.join(outdir, "productPricingApple.mjs")
    ),
    bundle(
      path.join(projectRoot, "src/context/cartOperations.ts"),
      path.join(outdir, "cartOpsApple.mjs")
    ),
    bundle(
      path.join(projectRoot, "src/types/order.ts"),
      path.join(outdir, "orderTypesApple.mjs")
    ),
    bundle(
      path.join(projectRoot, "src/orders/orderSelectionValidation.ts"),
      path.join(outdir, "orderValidationApple.mjs")
    ),
  ]);

  const makeIphone = (name, slug) => ({
    id: slug,
    slug,
    name,
    model: name,
    category: "iPhones",
    mainWebsiteSection: "iPhone",
    brand: "Apple",
  });

  // =========================================================================
  // 1. iPhone Air & iPhone Duo — eSIM ONLY WORLDWIDE (Apple 118569 / 108044)
  // =========================================================================
  for (const [name, slug, validSpecs] of [
    [
      "iPhone Air",
      "iphone-air",
      [
        ["A3260", "US"],
        ["A3260", "AE"],
        ["A3516", "JP"],
        ["A3517", "GB"],
        ["A3518", "CN"],
      ],
    ],
    [
      "iPhone Duo",
      "iphone-duo",
      [
        ["A3447", "US"],
        ["A3719", "AE"],
        ["A3719", "CA"],
        ["A3720", "GB"],
        ["A3720", "HK"],
        ["A3721", "CN"],
      ],
    ],
  ]) {
    const product = makeIphone(name, slug);
    const profile = iphoneSimMod.getIphoneSimCompatibility(product);
    assert.equal(profile.compatibilityMode, "esim-only-worldwide", `${name} must be eSIM-only worldwide`);
    assert.deepEqual(profile.allowedSimConfigurations, ["esim-only"], `${name} allows ONLY esim-only`);

    for (const [modelId, region] of validSpecs) {
      const ok = iphoneSimMod.validateIphoneVariantHardwareCompatibility(product, {
        appleModelIdentifier: modelId,
        regionOfSale: region,
        simConfiguration: "esim-only",
      });
      assert.equal(ok.valid, true, `${name} ${modelId} (${region}) eSIM-only must pass`);
      assert.equal(ok.needsHardwareVerification, false);

      const badNano = iphoneSimMod.validateIphoneVariantHardwareCompatibility(product, {
        appleModelIdentifier: modelId,
        regionOfSale: region,
        simConfiguration: "nano-sim-esim",
      });
      assert.equal(badNano.valid, false, `${name} ${modelId} (${region}) must REJECT nano-sim-esim`);

      const badDual = iphoneSimMod.validateIphoneVariantHardwareCompatibility(product, {
        appleModelIdentifier: modelId,
        regionOfSale: region,
        simConfiguration: "dual-physical-sim",
      });
      assert.equal(badDual.valid, false, `${name} ${modelId} (${region}) must REJECT dual-physical-sim`);
    }
  }

  // =========================================================================
  // 2. iPhone 13 Pro CORRECTION (Apple 118569 / 108044 / 109317 / 108898)
  //    Must be Nano-SIM + eSIM (NOT "Physical SIM only"!) + Dual Nano-SIM (CN/HK/MO)
  // =========================================================================
  const iphone13Pro = makeIphone("iPhone 13 Pro", "iphone-13-pro");
  const p13Pro = iphoneSimMod.getIphoneSimCompatibility(iphone13Pro);
  assert.equal(p13Pro.appleVerified, true);
  assert.equal(p13Pro.supportsNanoSimAndEsim, true, "iPhone 13 Pro supports Nano-SIM + eSIM");
  assert.equal(p13Pro.supportsDualEsim, true, "iPhone 13 Pro supports Dual eSIM");
  assert.equal(p13Pro.supportsDualPhysicalSim, true, "iPhone 13 Pro supports Dual Nano-SIM in CN/HK/MO (A2639)");
  assert.equal(p13Pro.supportsEsimOnly, false, "iPhone 13 Pro has no eSIM-only model");
  assert.match(p13Pro.hardwareSummary, /Nano-SIM \+ eSIM/i, "iPhone 13 Pro summary must clearly state Nano-SIM + eSIM");
  assert.doesNotMatch(p13Pro.hardwareSummary, /Physical SIM[- ]only/i, "iPhone 13 Pro must NEVER be labeled Physical SIM only");

  // Exact regional A-number checks on iPhone 13 Pro
  assert.equal(
    iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone13Pro, {
      appleModelIdentifier: "A2483",
      regionOfSale: "US",
      simConfiguration: "nano-sim-esim",
    }).valid,
    true,
    "iPhone 13 Pro A2483 (US) supports Nano-SIM + eSIM"
  );
  assert.equal(
    iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone13Pro, {
      appleModelIdentifier: "A2638",
      regionOfSale: "GB",
      simConfiguration: "nano-sim-esim",
    }).valid,
    true,
    "iPhone 13 Pro A2638 (GB) supports Nano-SIM + eSIM"
  );
  assert.equal(
    iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone13Pro, {
      appleModelIdentifier: "A2639",
      regionOfSale: "HK",
      simConfiguration: "dual-physical-sim",
    }).valid,
    true,
    "iPhone 13 Pro A2639 (HK) supports Dual Nano-SIM"
  );
  assert.equal(
    iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone13Pro, {
      appleModelIdentifier: "A2638",
      regionOfSale: "GB",
      simConfiguration: "dual-physical-sim",
    }).valid,
    false,
    "iPhone 13 Pro A2638 (GB) must REJECT Dual Nano-SIM (only A2639 CN/HK/MO has dual nano-SIM)"
  );
  assert.equal(
    iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone13Pro, {
      appleModelIdentifier: "A2483",
      regionOfSale: "US",
      simConfiguration: "esim-only",
    }).valid,
    false,
    "iPhone 13 Pro A2483 (US) must REJECT eSIM-only"
  );

  // iPhone 13 mini & 12 mini do NOT have Dual physical nano-SIM even in HK/MO (Apple 108898)
  for (const [name, slug, hkModel, cnModel] of [
    ["iPhone 13 mini", "iphone-13-mini", "A2628", "A2629"],
    ["iPhone 12 mini", "iphone-12-mini", "A2399", "A2400"],
  ]) {
    const mini = makeIphone(name, slug);
    const miniCompat = iphoneSimMod.getIphoneSimCompatibility(mini);
    assert.equal(miniCompat.supportsDualPhysicalSim, false, `${name} does not support Dual Nano-SIM`);
    assert.equal(
      iphoneSimMod.validateIphoneVariantHardwareCompatibility(mini, {
        appleModelIdentifier: hkModel,
        regionOfSale: "HK",
        simConfiguration: "nano-sim-esim",
      }).valid,
      true,
      `${name} ${hkModel} (HK) uses Nano-SIM + eSIM`
    );
    assert.equal(
      iphoneSimMod.validateIphoneVariantHardwareCompatibility(mini, {
        appleModelIdentifier: hkModel,
        regionOfSale: "HK",
        simConfiguration: "dual-physical-sim",
      }).valid,
      false,
      `${name} (HK) must REJECT Dual Nano-SIM`
    );
    assert.equal(
      iphoneSimMod.validateIphoneVariantHardwareCompatibility(mini, {
        appleModelIdentifier: cnModel,
        regionOfSale: "CN",
        simConfiguration: "other-verified",
        simConfigurationDescription: "Single Nano-SIM only (China mainland, no eSIM)",
      }).valid,
      true,
      `${name} ${cnModel} (CN) uses Single Nano-SIM only`
    );
  }

  // =========================================================================
  // 3. iPhone 14, 15, 16 Families — US/PR eSIM-Only, CA/AE/JP/GB Nano-SIM + eSIM,
  //    CN/HK/MO Dual Nano-SIM (except 16e: CN-only Dual Nano-SIM, HK/MO Nano-SIM + eSIM)
  // =========================================================================
  const iphone16Pro = makeIphone("iPhone 16 Pro", "iphone-16-pro");
  assert.equal(
    iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone16Pro, {
      appleModelIdentifier: "A3083",
      regionOfSale: "US",
      simConfiguration: "esim-only",
    }).valid,
    true,
    "iPhone 16 Pro A3083 (US) is eSIM Only"
  );
  assert.equal(
    iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone16Pro, {
      appleModelIdentifier: "A3292",
      regionOfSale: "AE",
      simConfiguration: "nano-sim-esim",
    }).valid,
    true,
    "iPhone 16 Pro A3292 (AE) is Nano-SIM + eSIM (NOT eSIM-only)"
  );
  assert.equal(
    iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone16Pro, {
      appleModelIdentifier: "A3292",
      regionOfSale: "AE",
      simConfiguration: "esim-only",
    }).valid,
    false,
    "iPhone 16 Pro A3292 (AE) must REJECT eSIM-only"
  );
  assert.equal(
    iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone16Pro, {
      appleModelIdentifier: "A3293",
      regionOfSale: "GB",
      simConfiguration: "nano-sim-esim",
    }).valid,
    true,
    "iPhone 16 Pro A3293 (GB) is Nano-SIM + eSIM"
  );
  assert.equal(
    iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone16Pro, {
      appleModelIdentifier: "A3294",
      regionOfSale: "HK",
      simConfiguration: "dual-physical-sim",
    }).valid,
    true,
    "iPhone 16 Pro A3294 (HK) is Dual Nano-SIM"
  );

  // iPhone 16e HK/MO uses Nano-SIM + eSIM (A3409); Dual Nano-SIM is China mainland ONLY (A3410)
  const iphone16e = makeIphone("iPhone 16e", "iphone-16e");
  assert.equal(
    iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone16e, {
      appleModelIdentifier: "A3409",
      regionOfSale: "HK",
      simConfiguration: "nano-sim-esim",
    }).valid,
    true,
    "iPhone 16e A3409 (HK) is Nano-SIM + eSIM"
  );
  assert.equal(
    iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone16e, {
      appleModelIdentifier: "A3410",
      regionOfSale: "HK",
      simConfiguration: "dual-physical-sim",
    }).valid,
    false,
    "iPhone 16e A3410 is China mainland only — must REJECT HK"
  );

  // =========================================================================
  // 4. iPhone 17, 17e & 18 Families — 12+PR Region eSIM-Only Rule (Apple 118569)
  // =========================================================================
  const iphone17Pro = makeIphone("iPhone 17 Pro", "iphone-17-pro");
  const iphone18ProMax = makeIphone("iPhone 18 Pro Max", "iphone-18-pro-max");
  const iphone17e = makeIphone("iPhone 17e", "iphone-17e");

  // All 11 non-US eSIM-only regions MUST reject nano-sim-esim on iPhone 17 & 18!
  for (const reg of ["BH", "CA", "GU", "JP", "KW", "MX", "OM", "QA", "SA", "AE", "VI"]) {
    assert.equal(
      iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone17Pro, {
        appleModelIdentifier: "A3522",
        regionOfSale: reg,
        simConfiguration: "esim-only",
      }).valid,
      true,
      `iPhone 17 Pro A3522 (${reg}) is eSIM Only`
    );
    assert.equal(
      iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone17Pro, {
        regionOfSale: reg,
        simConfiguration: "nano-sim-esim",
      }).valid,
      false,
      `iPhone 17 Pro in ${reg} must REJECT nano-sim-esim (no physical SIM tray per Apple 118569)`
    );
    assert.equal(
      iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone18ProMax, {
        appleModelIdentifier: "A3716",
        regionOfSale: reg,
        simConfiguration: "esim-only",
      }).valid,
      true,
      `iPhone 18 Pro Max A3716 (${reg}) is eSIM Only`
    );
    assert.equal(
      iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone18ProMax, {
        regionOfSale: reg,
        simConfiguration: "nano-sim-esim",
      }).valid,
      false,
      `iPhone 18 Pro Max in ${reg} must REJECT nano-sim-esim`
    );
  }

  // UK / EU / HK / MO / Ghana on iPhone 17 & 18: Nano-SIM + eSIM (NOT eSIM-only, NOT Dual Nano-SIM)
  for (const reg of ["GB", "GH", "DE", "HK", "MO"]) {
    assert.equal(
      iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone18ProMax, {
        appleModelIdentifier: "A3717",
        regionOfSale: reg,
        simConfiguration: "nano-sim-esim",
      }).valid,
      true,
      `iPhone 18 Pro Max A3717 (${reg}) is Nano-SIM + eSIM`
    );
    assert.equal(
      iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone18ProMax, {
        regionOfSale: reg,
        simConfiguration: "esim-only",
      }).valid,
      false,
      `iPhone 18 Pro Max in ${reg} must REJECT eSIM-only`
    );
    assert.equal(
      iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone18ProMax, {
        regionOfSale: reg,
        simConfiguration: "dual-physical-sim",
      }).valid,
      false,
      `iPhone 18 Pro Max in ${reg} must REJECT Dual Nano-SIM (CN A3718 only)`
    );
  }

  // China mainland iPhone 18 Pro Max (A3718): Dual Nano-SIM + eSIM (Apple CN specs + 123879)
  assert.equal(
    iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone18ProMax, {
      appleModelIdentifier: "A3718",
      regionOfSale: "CN",
      simConfiguration: "dual-physical-sim",
    }).valid,
    true,
    "iPhone 18 Pro Max A3718 (CN) supports Dual Nano-SIM"
  );
  assert.equal(
    iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone18ProMax, {
      appleModelIdentifier: "A3718",
      regionOfSale: "CN",
      simConfiguration: "other-verified",
      simConfigurationDescription: "Dual Nano-SIM + eSIM (China mainland)",
    }).valid,
    true,
    "iPhone 18 Pro Max A3718 (CN) supports Dual Nano-SIM + eSIM verified description"
  );
  assert.equal(
    iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone18ProMax, {
      appleModelIdentifier: "A3718",
      regionOfSale: "CN",
      simConfiguration: "esim-only",
    }).valid,
    false,
    "iPhone 18 Pro Max A3718 (CN) has physical SIM tray — must REJECT eSIM-only"
  );

  // iPhone 17e China mainland (A3635) is Nano-SIM + eSIM, NOT Dual Nano-SIM!
  assert.equal(
    iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone17e, {
      appleModelIdentifier: "A3635",
      regionOfSale: "CN",
      simConfiguration: "nano-sim-esim",
    }).valid,
    true,
    "iPhone 17e A3635 (CN) is Nano-SIM + eSIM"
  );
  assert.equal(
    iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone17e, {
      appleModelIdentifier: "A3635",
      regionOfSale: "CN",
      simConfiguration: "dual-physical-sim",
    }).valid,
    false,
    "iPhone 17e A3635 (CN) must REJECT Dual Nano-SIM"
  );

  // =========================================================================
  // 5. Cross-model Apple Model Identifier rejection (never trust marketing name alone!)
  // =========================================================================
  const crossModelErr = iphoneSimMod.validateIphoneVariantHardwareCompatibility(iphone17Pro, {
    appleModelIdentifier: "A3083", // Belongs to iPhone 16 Pro (US)!
    regionOfSale: "US",
    simConfiguration: "esim-only",
  });
  assert.equal(crossModelErr.valid, false, "iPhone 16 Pro A3083 must be rejected on iPhone 17 Pro");
  assert.match(crossModelErr.message, /iPhone 16 Pro/, "Error identifies the real model owning A3083");

  // Storefront SIM hiding guard rejects corrupted variants cleanly
  assert.equal(
    iphoneSimMod.isVariantSimSupportedForIphone(makeIphone("iPhone Duo", "iphone-duo"), {
      simConfiguration: "nano-sim-esim",
    }),
    false,
    "Storefront hides unsupported nano-sim-esim on iPhone Duo"
  );
  assert.equal(
    iphoneSimMod.isVariantSimSupportedForIphone(iphone13Pro, {
      simConfiguration: "esim-only",
    }),
    false,
    "Storefront hides unsupported esim-only on iPhone 13 Pro"
  );

  // =========================================================================
  // 6. Regional Hardware Separation, Zero Price Copying, Cart & Order Snapshots
  // =========================================================================
  const iphone18ProMaxProduct = {
    ...iphone18ProMax,
    condition: "Brand New",
    conditionLane: "brand-new",
    price: 19400,
    stockQuantity: 15,
    stockStatus: "In Stock",
    available: true,
    storage: ["256GB", "512GB", "1TB"],
    colors: ["Desert Titanium", "Black Titanium"],
    defaultColor: "Desert Titanium",
    images: [],
    specs: [],
    box: [],
    description: "Test fixture iPhone 18 Pro Max multi-region inventory",
    imageTone: "dark",
    variants: [
      {
        id: "v-18pm-512-us",
        productId: "iphone-18-pro-max",
        title: "iPhone 18 Pro Max 512GB eSIM Only A3473 (US)",
        storage: "512GB",
        condition: "Brand New",
        appleModelIdentifier: "A3473",
        regionOfSale: "US",
        simConfiguration: "esim-only",
        price: 19400,
        stockQuantity: 5,
        stockStatus: "In Stock",
        available: true,
        position: 1,
      },
      {
        id: "v-18pm-512-ae",
        productId: "iphone-18-pro-max",
        title: "iPhone 18 Pro Max 512GB eSIM Only A3716 (AE)",
        storage: "512GB",
        condition: "Brand New",
        appleModelIdentifier: "A3716",
        regionOfSale: "AE",
        simConfiguration: "esim-only",
        price: 19900,
        stockQuantity: 3,
        stockStatus: "In Stock",
        available: true,
        position: 2,
      },
      {
        id: "v-18pm-512-gb",
        productId: "iphone-18-pro-max",
        title: "iPhone 18 Pro Max 512GB Nano-SIM + eSIM A3717 (GB)",
        storage: "512GB",
        condition: "Brand New",
        appleModelIdentifier: "A3717",
        regionOfSale: "GB",
        simConfiguration: "nano-sim-esim",
        price: 22200,
        stockQuantity: 4,
        stockStatus: "In Stock",
        available: true,
        position: 3,
      },
      {
        id: "v-18pm-512-cn",
        productId: "iphone-18-pro-max",
        title: "iPhone 18 Pro Max 512GB Dual Nano-SIM A3718 (CN)",
        storage: "512GB",
        condition: "Brand New",
        appleModelIdentifier: "A3718",
        regionOfSale: "CN",
        simConfiguration: "dual-physical-sim",
        price: 21500,
        stockQuantity: 2,
        stockStatus: "Low Stock",
        available: true,
        position: 4,
      },
      {
        id: "v-18pm-1tb-us",
        productId: "iphone-18-pro-max",
        title: "iPhone 18 Pro Max 1TB eSIM Only A3473 (US)",
        storage: "1TB",
        condition: "Brand New",
        appleModelIdentifier: "A3473",
        regionOfSale: "US",
        simConfiguration: "esim-only",
        price: 24800,
        stockQuantity: 2,
        stockStatus: "Low Stock",
        available: true,
        position: 5,
      },
      // Intentionally NO 1TB AE A3716, NO 1TB GB A3717, NO 1TB CN A3718!
    ],
  };

  // Every exact regional SKU resolves its own independent GH₵ price & stock
  const us512 = pricingMod.resolveConfiguredPrice(iphone18ProMaxProduct, {
    storage: "512GB",
    color: "Desert Titanium",
    simConfiguration: "esim-only",
    regionOfSale: "US",
    appleModelIdentifier: "A3473",
    conditionLane: "brand-new",
  });
  const ae512 = pricingMod.resolveConfiguredPrice(iphone18ProMaxProduct, {
    storage: "512GB",
    color: "Desert Titanium",
    simConfiguration: "esim-only",
    regionOfSale: "AE",
    appleModelIdentifier: "A3716",
    conditionLane: "brand-new",
  });
  const gb512 = pricingMod.resolveConfiguredPrice(iphone18ProMaxProduct, {
    storage: "512GB",
    color: "Desert Titanium",
    simConfiguration: "nano-sim-esim",
    regionOfSale: "GB",
    appleModelIdentifier: "A3717",
    conditionLane: "brand-new",
  });
  const cn512 = pricingMod.resolveConfiguredPrice(iphone18ProMaxProduct, {
    storage: "512GB",
    color: "Desert Titanium",
    simConfiguration: "dual-physical-sim",
    regionOfSale: "CN",
    appleModelIdentifier: "A3718",
    conditionLane: "brand-new",
  });
  const ae1tbMissing = pricingMod.resolveConfiguredPrice(iphone18ProMaxProduct, {
    storage: "1TB",
    color: "Desert Titanium",
    simConfiguration: "esim-only",
    regionOfSale: "AE",
    appleModelIdentifier: "A3716",
    conditionLane: "brand-new",
  });

  assert.equal(us512.purchasable, true);
  assert.equal(us512.price, 19400);
  assert.equal(us512.effectiveStock, 5);
  assert.equal(us512.variant.id, "v-18pm-512-us");

  assert.equal(ae512.purchasable, true);
  assert.equal(ae512.price, 19900);
  assert.equal(ae512.effectiveStock, 3);
  assert.equal(ae512.variant.id, "v-18pm-512-ae");

  assert.equal(gb512.purchasable, true);
  assert.equal(gb512.price, 22200);
  assert.equal(gb512.effectiveStock, 4);
  assert.equal(gb512.variant.id, "v-18pm-512-gb");

  assert.equal(cn512.purchasable, true);
  assert.equal(cn512.price, 21500);
  assert.equal(cn512.effectiveStock, 2);
  assert.equal(cn512.variant.id, "v-18pm-512-cn");

  assert.equal(
    ae1tbMissing.purchasable,
    false,
    "Unconfigured 1TB AE A3716 must NEVER fall back to 1TB US A3473 price or stock"
  );
  assert.equal(ae1tbMissing.price, 0, "Unconfigured regional variant has zero fallback price");
  assert.equal(ae1tbMissing.effectiveStock, 0, "Unconfigured regional variant has zero fallback stock");

  // Cart keeps US A3473 eSIM and AE A3716 eSIM of the same storage as TWO distinct lines!
  let cart = cartOpsMod.addCartItem(
    [],
    iphone18ProMaxProduct,
    "512GB",
    "Desert Titanium",
    1,
    us512.variant,
    undefined,
    {
      conditionLane: "brand-new",
      condition: "Brand New",
      finish: "Desert Titanium",
      simConfiguration: us512.variant.simConfiguration,
      regionOfSale: us512.variant.regionOfSale,
      appleModelIdentifier: us512.variant.appleModelIdentifier,
    }
  );
  cart = cartOpsMod.addCartItem(
    cart,
    iphone18ProMaxProduct,
    "512GB",
    "Desert Titanium",
    1,
    ae512.variant,
    undefined,
    {
      conditionLane: "brand-new",
      condition: "Brand New",
      finish: "Desert Titanium",
      simConfiguration: ae512.variant.simConfiguration,
      regionOfSale: ae512.variant.regionOfSale,
      appleModelIdentifier: ae512.variant.appleModelIdentifier,
    }
  );
  assert.equal(cart.length, 2, "US A3473 and AE A3716 eSIM SKUs stay separate Cart lines");
  assert.equal(cartOpsMod.getItemEffectivePrice(cart[0]), 19400);
  assert.equal(cartOpsMod.getItemEffectivePrice(cart[1]), 19900);

  // Order snapshot & Migration 033 client preflight verify exact region, model ID, and SIM
  const orderItems = orderTypesMod.cartItemsToOrderItems(cart);
  assert.equal(orderItems[0].variantId, "v-18pm-512-us");
  assert.equal(orderItems[0].specifications.regionOfSale, "US");
  assert.equal(orderItems[0].specifications.appleModelIdentifier, "A3473");
  assert.equal(orderItems[1].variantId, "v-18pm-512-ae");
  assert.equal(orderItems[1].specifications.regionOfSale, "AE");
  assert.equal(orderItems[1].specifications.appleModelIdentifier, "A3716");

  // Tampering regionOfSale or appleModelIdentifier against recorded variant MUST throw!
  assert.doesNotThrow(() =>
    orderValidationMod.assertOrderLineMatchesCatalog(
      orderItems[1],
      iphone18ProMaxProduct,
      ae512.variant,
      true
    )
  );
  assert.throws(
    () =>
      orderValidationMod.assertOrderLineMatchesCatalog(
        {
          ...orderItems[1],
          specifications: { ...orderItems[1].specifications, regionOfSale: "US" },
        },
        iphone18ProMaxProduct,
        ae512.variant,
        true
      ),
    /does not match the recorded variant/,
    "Order preflight rejects mismatched region_of_sale against exact variant"
  );

  const summary = orderTypesMod.formatOrderConfigurationSummary(orderItems);
  assert.match(summary, /United States \(US\)/);
  assert.match(summary, /United Arab Emirates \(AE\)/);
  assert.match(summary, /A3473/);
  assert.match(summary, /A3716/);

  // Audit flags incomplete hardware identity (Production iPhone 18 Pro Max 512GB case) & invalid rows
  const auditResult = iphoneSimMod.auditIphoneCatalogSimStatus([
    {
      ...iphone18ProMaxProduct,
      variants: [
        ...iphone18ProMaxProduct.variants,
        {
          id: "v-18pm-legacy-no-region",
          productId: "iphone-18-pro-max",
          title: "Legacy 512GB eSIM",
          storage: "512GB",
          condition: "Brand New",
          simConfiguration: "esim-only",
          price: 19400,
          stockQuantity: 5,
          stockStatus: "In Stock",
          available: true,
          position: 6,
        },
      ],
    },
  ]);
  assert.equal(auditResult[0].missingHardwareIdentityCount, 1, "Audit catches classified variants missing model ID or region");
  assert.equal(auditResult[0].status, "partially-configured");

  // Static source verification: Admin matrix, Configurator, PDP, and Migration 033 compatibility
  const [adminMatrixSrc, configuratorSrc, pdpSrc, migration033Src] = await Promise.all([
    readFile(path.join(projectRoot, "src/components/admin/AdminIphoneSimPricingMatrix.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/components/buy/AppleDeviceConfigurator.tsx"), "utf8"),
    readFile(path.join(projectRoot, "src/pages/ProductDetailsPage.tsx"), "utf8"),
    readFile(path.join(projectRoot, "supabase/migrations/033_hardware_metadata_and_atomic_checkout.sql"), "utf8"),
  ]);
  assert.match(adminMatrixSrc, /validateIphoneVariantHardwareCompatibility/);
  assert.match(adminMatrixSrc, /sim-matrix-apple-reference-strip/);
  assert.match(configuratorSrc, /isVariantSimSupportedForIphone/);
  assert.match(configuratorSrc, /scopedRegionalHardwareOptions/);
  assert.match(pdpSrc, /isVariantSimSupportedForIphone/);
  assert.match(pdpSrc, /pdp-region-selector/);
  assert.match(migration033Src, /product_variants_region_of_sale_format_check/);
  assert.match(migration033Src, /product_variants_sim_configuration_value_check/);
  assert.equal(hardwareMetaMod.formatSimConfigurationLabel("nano-sim-esim"), "Nano-SIM + eSIM");

  console.log("✓ All Apple Official iPhone SIM & Regional Hardware Compatibility tests passed.");
}
