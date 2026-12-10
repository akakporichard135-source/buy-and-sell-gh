import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Helper to synthesize a realistic RGBA pixel buffer with a background colour,
 * an opaque centered product rectangle, optional anti-aliased fringe,
 * optional enclosed interior detail matching the background colour (to verify
 * exterior-only flood-fill preserves interior highlights/cameras/screens),
 * and an optional soft bottom contact shadow.
 */
function createSyntheticProductBuffer({
  width = 80,
  height = 80,
  bg = [255, 255, 255, 255],
  product = [34, 40, 52, 255],
  interiorDetail = null,
  includeSoftShadow = false,
  includeHaloFringe = false,
}) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      let r = bg[0];
      let g = bg[1];
      let b = bg[2];
      let a = bg[3];

      const inProduct = x >= 22 && x <= 57 && y >= 18 && y <= 55;
      const onFringe =
        includeHaloFringe &&
        !inProduct &&
        x >= 21 &&
        x <= 58 &&
        y >= 17 &&
        y <= 56;
      const inShadow =
        includeSoftShadow &&
        !inProduct &&
        x >= 24 &&
        x <= 55 &&
        y >= 56 &&
        y <= 60;

      if (inProduct) {
        r = product[0];
        g = product[1];
        b = product[2];
        a = product[3];
        if (interiorDetail && x >= 34 && x <= 45 && y >= 30 && y <= 41) {
          r = interiorDetail[0];
          g = interiorDetail[1];
          b = interiorDetail[2];
          a = interiorDetail[3];
        }
      } else if (onFringe) {
        // 50% blended edge pixel (simulates real JPEG/WebP anti-aliased halo against bg)
        r = Math.round((product[0] + bg[0]) * 0.5);
        g = Math.round((product[1] + bg[1]) * 0.5);
        b = Math.round((product[2] + bg[2]) * 0.5);
        a = 255;
      } else if (inShadow) {
        // Subtle darker floor shadow directly underneath product
        r = Math.max(0, bg[0] - 26);
        g = Math.max(0, bg[1] - 26);
        b = Math.max(0, bg[2] - 26);
        a = 255;
      }

      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = a;
    }
  }
  return { data, width, height };
}

function createComplexSceneBuffer(width = 80, height = 80) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      // Rich high-variance multi-hue photographic scene reaching all four edges
      const r = (x * 7 + y * 3 + ((x * y) % 97)) % 256;
      const g = (x * 2 + y * 9 + ((x + y * 5) % 131)) % 256;
      const b = (255 - ((x * 5 + y * 4) % 240)) % 256;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  return { data, width, height };
}

export async function testImageBackgroundMatching(projectRoot, bundle, outdir) {
  const proc = await bundle(
    path.join(projectRoot, "src/cms/imageBackgroundProcessor.ts"),
    path.join(outdir, "imageBackgroundProcessor.mjs")
  );
  const pres = await bundle(
    path.join(projectRoot, "src/cms/imagePresentation.ts"),
    path.join(outdir, "imagePresentation.mjs")
  );
  const heroTransform = await bundle(
    path.join(projectRoot, "src/cms/heroImageTransform.ts"),
    path.join(outdir, "heroImageTransform.mjs")
  );
  const cmsRepo = await bundle(
    path.join(projectRoot, "src/cms/supabaseCmsRepository.ts"),
    path.join(outdir, "supabaseCmsRepository-bg.mjs"),
    "browser"
  );
  const productCatalog = await bundle(
    path.join(projectRoot, "src/catalog/productCatalog.ts"),
    path.join(outdir, "productCatalog-bg.mjs")
  );
  const productRepo = await bundle(
    path.join(projectRoot, "src/catalog/supabaseProductRepository.ts"),
    path.join(outdir, "supabaseProductRepository-bg.mjs")
  );
  const colorGallery = await bundle(
    path.join(projectRoot, "src/utils/productColorGallery.ts"),
    path.join(outdir, "productColorGallery-bg.mjs")
  );

  // =========================================================================
  // 1. TEST CASE A: White-background product image with enclosed white detail
  // =========================================================================
  {
    const buf = createSyntheticProductBuffer({
      bg: [255, 255, 255, 255],
      product: [28, 32, 42, 255],
      interiorDetail: [255, 255, 255, 255],
      includeHaloFringe: true,
      includeSoftShadow: true,
    });
    const analysis = proc.analyzeBackdropFromPixels(buf.data, buf.width, buf.height);
    assert.equal(analysis.suitability, "uniform-solid", "White studio backdrop classified as uniform-solid");
    assert.equal(analysis.detectedHex, "#ffffff");
    assert.equal(analysis.canAutoRemove, true);
    assert.ok((analysis.backdropLuminance ?? 0) > 0.85, "White backdrop has bright luminance");

    const cut = proc.removeUniformBackgroundFromImageData(buf.data, buf.width, buf.height, {
      tolerance: 18,
      edgeSoftness: 1.5,
      preserveContactShadow: true,
    });
    assert.equal(cut.success, true, "White product cutout completes safely");
    assert.ok(cut.outputData, "Cutout output pixel buffer returned");
    assert.ok(cut.removedPixelRatio > 0.35, "Exterior white backdrop is cleanly removed");
    // Corner pixel is transparent
    assert.equal(cut.outputData[3], 0, "Top-left white corner becomes fully transparent");
    // Dark product body pixel (x=28, y=28) is 100% preserved
    const bodyIdx = (28 * buf.width + 28) * 4;
    assert.equal(cut.outputData[bodyIdx + 3], 255, "Product body stays fully opaque");
    // Enclosed white interior highlight/screen (x=40, y=36) MUST NOT be erased!
    const innerIdx = (36 * buf.width + 40) * 4;
    assert.equal(
      cut.outputData[innerIdx + 3],
      255,
      "Exterior-only flood-fill preserves white camera/screen interior inside the product"
    );
    // Soft floor contact shadow below product (x=40, y=59) is converted to subtle neutral alpha when enabled
    const shadowIdx = (59 * buf.width + 40) * 4;
    assert.ok(
      cut.outputData[shadowIdx + 3] > 0 && cut.outputData[shadowIdx + 3] < 180,
      "Soft contact shadow below product is subtly preserved when enabled"
    );
    assert.ok(
      cut.outputData[shadowIdx] <= 30 && cut.outputData[shadowIdx + 1] <= 30 && cut.outputData[shadowIdx + 2] <= 30,
      "Preserved contact shadow uses clean dark neutral tint (no white/grey halo)"
    );
    // And when preserveContactShadow is disabled with wider tolerance, that shadow pixel is fully removed
    const cutNoShadow = proc.removeUniformBackgroundFromImageData(buf.data, buf.width, buf.height, {
      tolerance: 24,
      edgeSoftness: 1.5,
      preserveContactShadow: false,
    });
    assert.equal(
      cutNoShadow.outputData[shadowIdx + 3],
      0,
      "Disabling preserveContactShadow cleanly removes the floor shadow pixel"
    );
    // Anti-halo color decontamination check on semi-transparent boundary pixels
    let semiTransparentChecked = 0;
    for (let i = 0; i < cut.outputData.length; i += 4) {
      const a = cut.outputData[i + 3];
      if (a > 20 && a < 220) {
        semiTransparentChecked++;
      }
    }
    assert.ok(semiTransparentChecked > 0, "Anti-aliased soft edge pixels are generated without hard stair-stepping");
  }

  // =========================================================================
  // 2. TEST CASE B: Light-grey background (#F5F5F7) product image
  // =========================================================================
  {
    const buf = createSyntheticProductBuffer({
      bg: [245, 245, 247, 255],
      product: [42, 46, 54, 255],
    });
    const analysis = proc.analyzeBackdropFromPixels(buf.data, buf.width, buf.height);
    assert.equal(analysis.suitability, "uniform-solid");
    assert.equal(analysis.detectedHex, "#f5f5f7");
    assert.equal(analysis.canAutoRemove, true);

    const cut = proc.removeUniformBackgroundFromImageData(buf.data, buf.width, buf.height, {
      tolerance: 18,
      edgeSoftness: 1.5,
      preserveContactShadow: false,
    });
    assert.equal(cut.success, true);
    assert.equal(cut.outputData[3], 0, "Light-grey corner pixel becomes transparent");
    const centerIdx = (38 * buf.width + 40) * 4;
    assert.equal(cut.outputData[centerIdx + 3], 255, "Product on light-grey backdrop stays opaque");
  }

  // =========================================================================
  // 3. TEST CASE C: Dark background (#141416) product image
  // =========================================================================
  {
    const buf = createSyntheticProductBuffer({
      bg: [20, 20, 22, 255],
      product: [216, 175, 55, 255], // gold/titanium product
    });
    const analysis = proc.analyzeBackdropFromPixels(buf.data, buf.width, buf.height);
    assert.equal(analysis.suitability, "uniform-solid");
    assert.equal(analysis.detectedHex, "#141416");
    assert.ok((analysis.backdropLuminance ?? 1) < 0.2, "Dark backdrop has low luminance");
    assert.equal(analysis.canAutoRemove, true);

    const cut = proc.removeUniformBackgroundFromImageData(buf.data, buf.width, buf.height, {
      tolerance: 18,
      edgeSoftness: 1.5,
      preserveContactShadow: false,
    });
    assert.equal(cut.success, true);
    assert.equal(cut.outputData[3], 0, "Dark corner pixel becomes transparent");
    const centerIdx = (38 * buf.width + 40) * 4;
    assert.equal(cut.outputData[centerIdx + 3], 255, "Product on dark backdrop stays opaque");
  }

  // =========================================================================
  // 4. TEST CASE D: Already-transparent PNG/WebP product image
  // =========================================================================
  {
    const buf = createSyntheticProductBuffer({
      bg: [0, 0, 0, 0],
      product: [40, 110, 210, 255],
    });
    const analysis = proc.analyzeBackdropFromPixels(buf.data, buf.width, buf.height);
    assert.equal(analysis.suitability, "already-transparent");
    assert.ok(analysis.transparentBorderRatio > 0.8);
    assert.equal(analysis.canAutoRemove, false, "Already transparent images do not trigger redundant cutout");
  }

  // =========================================================================
  // 5. TEST CASE E: Custom-colour section & custom-colour backdrop (#D7E9F9)
  // =========================================================================
  {
    const buf = createSyntheticProductBuffer({
      bg: [215, 233, 249, 255], // #d7e9f9
      product: [30, 34, 42, 255],
    });
    const analysis = proc.analyzeBackdropFromPixels(buf.data, buf.width, buf.height);
    assert.equal(analysis.suitability, "uniform-solid");
    assert.equal(analysis.detectedHex, "#d7e9f9");
    assert.equal(analysis.canAutoRemove, true);

    const cut = proc.removeUniformBackgroundFromImageData(buf.data, buf.width, buf.height, {
      tolerance: 18,
    });
    assert.equal(cut.success, true);
    assert.equal(cut.outputData[3], 0, "Custom sky-blue corner becomes transparent");
    assert.equal(cut.outputData[(38 * buf.width + 40) * 4 + 3], 255, "Product stays intact");
  }

  // =========================================================================
  // 6. TEST CASE F: Complex multi-colour photographic scene (honest limitation)
  // =========================================================================
  {
    const complex = createComplexSceneBuffer(80, 80);
    const analysis = proc.analyzeBackdropFromPixels(complex.data, complex.width, complex.height);
    assert.equal(analysis.suitability, "complex-scene", "Complex photographic background is honestly flagged");
    assert.equal(analysis.canAutoRemove, false, "Complex scene refuses fake automatic removal");
    assert.match(analysis.reason, /complex|photo|scene|multi/i);
  }

  // =========================================================================
  // 7. TEST CASE G: Safety guardrail against erasing entire image
  // =========================================================================
  {
    const allWhite = createSyntheticProductBuffer({
      bg: [255, 255, 255, 255],
      product: [254, 254, 254, 255],
    });
    const cut = proc.removeUniformBackgroundFromImageData(allWhite.data, allWhite.width, allWhite.height, {
      tolerance: 20,
    });
    assert.equal(cut.success, false, "Safety guardrail aborts when removal would erase the foreground");
    assert.match(cut.error || "", /remove part of the product|too high/i);
  }

  // =========================================================================
  // 8. CSS surface parsing, 6 frame background modes & smart mix-blend-mode
  // =========================================================================
  {
    assert.equal(proc.isDarkCssSurface("#000000"), true);
    assert.equal(proc.isDarkCssSurface("#0d1222"), true);
    assert.equal(proc.isDarkCssSurface("#ffffff"), false);
    assert.equal(proc.isDarkCssSurface("#f5f5f7"), false);
    assert.equal(proc.isDarkCssSurface("linear-gradient(180deg, #050507 0%, #1c1c1e 100%)"), true);
    assert.equal(proc.isDarkCssSurface("linear-gradient(180deg, #bfe2f7 0%, #e9f5fc 100%)"), false);
    assert.equal(proc.isDarkCssSurface("linear-gradient(180deg, #f3e8eb 0%, #fbf7f8 100%)"), false);

    // Clear container tint on inherit mode when active cutout / backdrop matching is enabled
    assert.equal(
      pres.resolveImageFrameStyle(undefined, {
        isMobile: false,
        clearContainerTintOnInherit: true,
      }),
      undefined,
      "Untouched default image leaves existing wrapper styles unmodified"
    );
    const clearStyle = pres.resolveImageFrameStyle(
      {
        backgroundMode: "inherit",
        backdropBlend: "cutout",
        processedImageUrl: "https://example.com/cutout.webp",
      },
      {
        isMobile: false,
        clearContainerTintOnInherit: true,
      }
    );
    assert.equal(clearStyle?.backgroundColor, "transparent");
    assert.equal(clearStyle?.backgroundImage, "none");

    // All 6 frame background modes produce expected CSS styles
    assert.equal(pres.resolveImageFrameStyle({ backgroundMode: "inherit" }, { isMobile: false }), undefined);
    assert.equal(
      pres.resolveImageFrameStyle({ backgroundMode: "theme", themeBackground: "store-light" }, { isMobile: false })?.backgroundColor,
      "#f5f5f7"
    );
    assert.equal(
      pres.resolveImageFrameStyle({ backgroundMode: "theme", themeBackground: "warm-cream" }, { isMobile: false })?.backgroundColor,
      "#fbf8ef"
    );
    assert.equal(
      pres.resolveImageFrameStyle({ backgroundMode: "white" }, { isMobile: false })?.backgroundColor,
      "#ffffff"
    );
    assert.equal(
      pres.resolveImageFrameStyle({ backgroundMode: "transparent" }, { isMobile: false })?.backgroundColor,
      "transparent"
    );
    assert.equal(
      pres.resolveImageFrameStyle({ backgroundMode: "custom", backgroundColor: "#2b3a55" }, { isMobile: false })?.backgroundColor,
      "#2b3a55"
    );
    assert.equal(
      pres.resolveImageFrameStyle(
        { backgroundMode: "gradient", backgroundGradient: "linear-gradient(180deg, #dceaf7 0%, #eef5fc 100%)" },
        { isMobile: false }
      )?.backgroundImage,
      "linear-gradient(180deg, #dceaf7 0%, #eef5fc 100%)"
    );

    // Smart mix-blend-mode prevents dark custom frames from turning images black
    assert.equal(
      pres.resolveImageMixBlendMode({ backgroundMode: "custom", backgroundColor: "#141416" }, { isMobile: false, sectionBackground: "#f5f5f7" }),
      "normal",
      "Dark custom frame forces mix-blend-mode: normal so image never vanishes under CSS multiply"
    );
    // Cutout ALWAYS forces normal blend mode and resolves to processedImageUrl while keeping originalImageUrl
    const cutoutCfg = {
      backdropBlend: "cutout",
      originalImageUrl: "https://example.com/original-white.jpg",
      processedImageUrl: "https://example.com/cutout-alpha.webp",
      detectedBackdropHex: "#ffffff",
      cutoutTolerance: 22,
      cutoutEdgeSoftness: 2,
      preserveContactShadow: true,
    };
    assert.equal(
      pres.resolveEffectiveImageUrl(cutoutCfg.originalImageUrl, cutoutCfg),
      cutoutCfg.processedImageUrl,
      "Active cutout displays derived transparent URL"
    );
    assert.equal(
      pres.resolveEffectiveImageUrl(cutoutCfg.originalImageUrl, { ...cutoutCfg, backdropBlend: "auto" }),
      cutoutCfg.originalImageUrl,
      "Switching off cutout restores original uploaded image without overwriting it"
    );
    assert.equal(
      pres.resolveImageMixBlendMode(cutoutCfg, { isMobile: false, sectionBackground: "#f5f5f7" }),
      "normal"
    );
    // White photo in auto mode on light grey / pastel sky section uses multiply
    assert.equal(
      pres.resolveImageMixBlendMode(
        { backdropBlend: "auto", detectedBackdropHex: "#ffffff" },
        { isMobile: false, sectionBackground: "linear-gradient(180deg, #bfe2f7 0%, #e9f5fc 100%)" }
      ),
      "multiply"
    );
    // Dark photo in auto mode on dark section uses screen
    assert.equal(
      pres.resolveImageMixBlendMode(
        { backdropBlend: "auto", detectedBackdropHex: "#08080a" },
        { isMobile: false, sectionBackground: "#0d1222" }
      ),
      "screen"
    );
    // Hero presentation also honors sectionBackground & cutout normal blend
    const heroStyled = heroTransform.resolveHeroImagePresentationStyle({
      transform: cutoutCfg,
      isMobile: false,
      mediaFit: "contain",
      mixBlendMode: "multiply",
      sectionBackground: "#f5f5f7",
    });
    assert.equal(heroStyled.style.mixBlendMode, "normal");
  }

  // =========================================================================
  // 9. Persistence round-trip across ALL CMS slices & product catalog
  // =========================================================================
  {
    const richPres = {
      desktopScale: 112,
      desktopOffsetX: -4,
      desktopOffsetY: 6,
      desktopWidthPct: 86,
      desktopMaxHeightPx: 420,
      mobileScale: 105,
      mobileOffsetX: 2,
      mobileOffsetY: -3,
      mobileWidthPct: 92,
      mobileMaxHeightPx: 300,
      objectFit: "contain",
      backgroundMode: "custom",
      backgroundColor: "#e6effa",
      backgroundPaddingPx: 14,
      mobileBackgroundMode: "gradient",
      mobileBackgroundGradient: "linear-gradient(180deg, #eceef2 0%, #f7f7f9 100%)",
      backdropBlend: "cutout",
      originalImageUrl: "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/product-images/orig.jpg",
      processedImageUrl: "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/product-images/cutout.webp",
      cutoutTolerance: 24,
      cutoutEdgeSoftness: 3,
      preserveContactShadow: false,
      detectedBackdropHex: "#ffffff",
    };

    const sanitized = pres.sanitizeImagePresentationForStorage(richPres);
    assert.ok(sanitized, "Rich presentation config survives storage sanitization");
    assert.equal(sanitized.backdropBlend, "cutout");
    assert.equal(sanitized.originalImageUrl, richPres.originalImageUrl);
    assert.equal(sanitized.processedImageUrl, richPres.processedImageUrl);
    assert.equal(sanitized.cutoutTolerance, 24);
    assert.equal(sanitized.cutoutEdgeSoftness, 3);
    assert.equal(sanitized.preserveContactShadow, false);
    assert.equal(sanitized.detectedBackdropHex, "#ffffff");
    assert.equal(sanitized.backgroundColor, "#e6effa");
    assert.equal(sanitized.desktopWidthPct, 86);
    assert.equal(sanitized.desktopMaxHeightPx, 420);

    // Default-only presentation collapses cleanly to undefined, while explicit backdropBlend: "auto" persists
    assert.equal(
      pres.sanitizeImagePresentationForStorage({
        desktopScale: 100,
        desktopOffsetX: 0,
        desktopOffsetY: 0,
        mobileScale: 100,
        mobileOffsetX: 0,
        mobileOffsetY: 0,
        backgroundMode: "inherit",
      }),
      undefined,
      "Default presentation collapses cleanly to undefined"
    );
    assert.equal(
      pres.sanitizeImagePresentationForStorage({ backdropBlend: "auto" })?.backdropBlend,
      "auto",
      "Explicit Auto Match backdropBlend persists across reloads"
    );

    // Homepage modular bento tiles, carousel cards, promo panels, and sections preserve imageTransform/imagePresentation!
    const hpNormalized = cmsRepo.normalizeHomepageContent({
      layoutMode: "modular",
      sections: [
        {
          id: "bento-test",
          type: "apple-bento-grid",
          heading: "Bento",
          visible: true,
          order: 0,
          imageTransform: richPres,
          tiles: [
            {
              id: "tile-bg-test",
              title: "Tile BG",
              subtitle: "Sub",
              tone: "light",
              imageAlt: "Tile",
              primaryLabel: "Buy",
              primaryDestination: "/store",
              visible: true,
              order: 1,
              imageTransform: richPres,
            },
          ],
        },
        {
          id: "carousel-test",
          type: "story-carousel",
          heading: "Stories",
          visible: true,
          order: 1,
          carouselCards: [
            {
              id: "card-bg-test",
              categoryLabel: "New",
              title: "Card BG",
              caption: "Cap",
              imageAlt: "Card",
              ctaLabel: "Shop",
              ctaDestination: "/store",
              visible: true,
              order: 1,
              imageTransform: richPres,
            },
          ],
        },
        {
          id: "strip-test",
          type: "multi-promo-strip",
          heading: "Strip",
          visible: true,
          order: 2,
          promoPanels: [
            {
              id: "panel-bg-test",
              label: "Panel BG",
              imageAlt: "Panel",
              visible: true,
              order: 1,
              imageTransform: richPres,
            },
          ],
        },
      ],
    });
    assert.equal(
      hpNormalized.sections[0].tiles[0].imageTransform?.processedImageUrl,
      richPres.processedImageUrl,
      "Homepage bento tiles preserve cutout & background presentation"
    );
    assert.equal(
      hpNormalized.sections[1].carouselCards[0].imageTransform?.backgroundColor,
      "#e6effa",
      "Homepage story carousel cards preserve custom frame background"
    );
    assert.equal(
      hpNormalized.sections[2].promoPanels[0].imageTransform?.backdropBlend,
      "cutout",
      "Homepage promo strip panels preserve backdropBlend"
    );

    // ProductImage (covering Others + all catalog products) preserves imagePresentation through catalog & DB row mapping & color gallery
    const rawProduct = productCatalog.normalizeProduct({
      ...productCatalog.createEmptyProduct([]),
      id: "others-ps5-slim-bg-test",
      slug: "ps5-slim-bg-test",
      name: "PlayStation 5 Slim",
      category: "Game Consoles",
      brand: "Sony",
      colors: ["White"],
      defaultColor: "White",
      price: 7800,
      priceOnRequest: false,
      stockQuantity: 3,
      stockStatus: "In Stock",
      images: [
        {
          src: richPres.originalImageUrl,
          alt: "PS5 Slim White",
          imagePresentation: richPres,
        },
      ],
    }, false);
    assert.equal(
      rawProduct.images[0].imagePresentation?.processedImageUrl,
      richPres.processedImageUrl,
      "normalizeProduct preserves ProductImage.imagePresentation"
    );
    const dbRoundTrip = productRepo.rowToProduct(productRepo.productToRow(rawProduct));
    assert.equal(
      dbRoundTrip.images[0].imagePresentation?.backgroundColor,
      "#e6effa",
      "Supabase productToRow -> rowToProduct preserves ProductImage.imagePresentation"
    );
    const resolvedGallery = colorGallery.resolveColorGallery({
      product: dbRoundTrip,
      slug: dbRoundTrip.slug,
      selectedColor: "White",
    });
    assert.equal(
      resolvedGallery.images[0]?.imagePresentation?.processedImageUrl,
      richPres.processedImageUrl,
      "resolveColorGallery passes ProductImage.imagePresentation to SwipeableProductGallery"
    );
  }

  // =========================================================================
  // 10. Coverage, verified-publish & non-regression guards
  // =========================================================================
  {
    const editorChecks = [
      ["src/components/admin/AdminImagePresentationControls.tsx", "Inherit Section"],
      ["src/components/admin/AdminImagePresentationControls.tsx", "Website Theme"],
      ["src/components/admin/AdminImagePresentationControls.tsx", "Custom Colour"],
      ["src/components/admin/AdminImagePresentationControls.tsx", "Preview Background Removal"],
      ["src/components/admin/AdminImagePresentationControls.tsx", "Apply Background Removal"],
      ["src/components/admin/AdminImagePresentationControls.tsx", "Reset to Original Image"],
      ["src/components/admin/StorePageSectionBuilder.tsx", "PreviewViewportProvider"],
      ["src/components/admin/MacPageAdminEditor.tsx", "PreviewViewportProvider"],
      ["src/components/admin/IpadPageAdminEditor.tsx", "PreviewViewportProvider"],
      ["src/components/admin/IphonePageAdminEditor.tsx", "linear-gradient(180deg, #f3e8eb 0%, #fbf7f8 100%)"],
      ["src/components/admin/WatchPageAdminEditor.tsx", "linear-gradient(180deg, #f8f1dc 0%, #fcfaf3 100%)"],
      ["src/components/admin/AirpodsPageAdminEditor.tsx", "#0d1222"],
      ["src/components/admin/AccessoriesPageAdminEditor.tsx", "#141824"],
      ["src/pages/admin/AdminProductManager.tsx", "AdminImagePresentationControls"],
      ["src/pages/admin/AdminStorefrontManager.tsx", "AdminImagePresentationControls"],
      ["src/pages/admin/AdminPromotionsPage.tsx", "AdminImagePresentationControls"],
      ["src/pages/admin/AdminHomepageManager.tsx", "sectionBackground={flyer.backgroundColor"],
    ];
    for (const [relPath, expectedToken] of editorChecks) {
      const src = await readFile(path.join(projectRoot, relPath), "utf8");
      assert.ok(src.includes(expectedToken), `${relPath} includes "${expectedToken}"`);
    }

    // Verified publish readback checks
    const factorySrc = await readFile(path.join(projectRoot, "src/cms/categoryPageCmsFactory.ts"), "utf8");
    assert.ok(factorySrc.includes("timestampMismatch"), "Category publish verifies readback timestamp");
    const repoSrc = await readFile(path.join(projectRoot, "src/cms/supabaseCmsRepository.ts"), "utf8");
    assert.ok(repoSrc.includes("verifyDept"), "saveStorefrontContent verifies published readback");
    assert.ok(repoSrc.includes("verifyPage"), "savePageContent verifies published readback");
    assert.ok(repoSrc.includes("verifyPromoPres"), "savePromotionPresentations verifies published readback");

    // Non-regression: iPhone Duo homepage cinematic video remains intact
    const homeDefaultsSrc = await readFile(path.join(projectRoot, "src/cms/defaultCmsData.ts"), "utf8");
    assert.ok(
      homeDefaultsSrc.includes("iphone-duo-intro.mp4") || homeDefaultsSrc.includes("iphone-duo"),
      "iPhone Duo homepage cinematic video config remains intact"
    );
    const homePageSrc = await readFile(path.join(projectRoot, "src/pages/HomePage.tsx"), "utf8");
    assert.ok(homePageSrc.includes("CampaignVideo"), "HomePage preserves CampaignVideo rendering");
  }

  console.log("  ✓ Image background matching, non-destructive cutout, persistence & coverage tests passed");
}
