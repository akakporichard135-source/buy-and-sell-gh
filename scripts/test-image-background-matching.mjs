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
  const autoMatch = await bundle(
    path.join(projectRoot, "src/cms/autoBackgroundMatch.ts"),
    path.join(outdir, "autoBackgroundMatch.mjs")
  );
  const storeContrast = await bundle(
    path.join(projectRoot, "src/components/store/storeCardContrast.ts"),
    path.join(outdir, "storeCardContrast.mjs"),
    "browser"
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

    // Clear container tint on inherit mode (even for unmodified transparent PNG uploads!)
    const clearDefaultInherit = pres.resolveImageFrameStyle(undefined, {
      isMobile: false,
      clearContainerTintOnInherit: true,
    });
    assert.equal(
      clearDefaultInherit?.backgroundColor,
      "transparent",
      "clearContainerTintOnInherit clears residual wrapper tint even when presentation is default/undefined"
    );
    assert.equal(clearDefaultInherit?.backgroundImage, "none");

    // Without clearContainerTintOnInherit, untouched default image leaves existing wrapper styles unmodified
    assert.equal(
      pres.resolveImageFrameStyle(undefined, { isMobile: false }),
      undefined,
      "Untouched default image without clearContainerTintOnInherit leaves wrapper styles unmodified"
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

    // =========================================================================
    // 10b. Transparent PNG inheritance across Black, White, Custom-Colour sections,
    //      iPhone 18 Pro hero workflow, all 10 Admin controls, image replacement & PNG MIME
    // =========================================================================
    {
      // Scenario 1: Transparent PNG on Black (#000000) section — iPhone 18 Pro hero
      const blackInheritFrame = pres.resolveImageFrameStyle(
        { backgroundMode: "inherit" },
        { isMobile: false, clearContainerTintOnInherit: true }
      );
      assert.equal(blackInheritFrame?.backgroundColor, "transparent", "Black hero Inherit clears frame fill");
      assert.equal(blackInheritFrame?.backgroundImage, "none");
      const blackInheritImg = pres.resolveImagePresentationStyle(
        { backgroundMode: "inherit" },
        { isMobile: false, defaultFit: "contain", sectionBackground: "#000000" }
      );
      assert.equal(blackInheritImg?.mixBlendMode, "normal", "Black hero prevents multiply from hiding transparent PNG");

      const blackTransparentFrame = pres.resolveImageFrameStyle(
        { backgroundMode: "transparent", desktopScale: 118, desktopOffsetX: -5, desktopOffsetY: -8 },
        { isMobile: false, clearContainerTintOnInherit: true }
      );
      assert.equal(blackTransparentFrame?.backgroundColor, "transparent");
      assert.equal(blackTransparentFrame?.backgroundImage, "none");
      const blackTransparentImg = pres.resolveImagePresentationStyle(
        { backgroundMode: "transparent", desktopScale: 118, desktopOffsetX: -5, desktopOffsetY: -8 },
        { isMobile: false, defaultFit: "contain", sectionBackground: "#000000" }
      );
      assert.equal(blackTransparentImg?.mixBlendMode, "normal");
      assert.ok(String(blackTransparentImg?.transform || "").includes("scale(1.18)"));
      assert.ok(String(blackTransparentImg?.transform || "").includes("translate3d(-5%, -8%, 0)"));

      // Scenario 2: Transparent PNG on White (#ffffff) section — independent frame control
      assert.equal(
        pres.resolveImageFrameStyle({ backgroundMode: "transparent" }, { isMobile: false })?.backgroundColor,
        "transparent"
      );
      assert.equal(
        pres.resolveImageMixBlendMode({ backgroundMode: "transparent" }, { isMobile: false, sectionBackground: "#ffffff" }),
        "normal",
        "Transparent mode forces normal blend even on white section"
      );
      const whiteSectionCustomFrame = pres.resolveImageFrameStyle(
        { backgroundMode: "custom", backgroundColor: "#0f172a", backgroundPaddingPx: 16 },
        { isMobile: false }
      );
      assert.equal(whiteSectionCustomFrame?.backgroundColor, "#0f172a", "Custom frame independent of white section");
      assert.equal(whiteSectionCustomFrame?.padding, "16px");
      assert.equal(whiteSectionCustomFrame?.overflow, "hidden");

      // Scenario 3: Transparent PNG on Custom-Colour section (#d8a72d gold / #1e3a8a blue / #e6f0fb light blue)
      assert.equal(
        pres.resolveImageMixBlendMode(
          { backgroundMode: "transparent" },
          { isMobile: false, sectionBackground: "#d8a72d" }
        ),
        "normal",
        "Transparent PNG on custom gold section is never tinted by CSS multiply"
      );
      assert.equal(
        pres.resolveImageMixBlendMode(
          { backgroundMode: "custom", backgroundColor: "#dbeafe" },
          { isMobile: false, sectionBackground: "#ffffff" }
        ),
        "normal",
        "Transparent PNG inside custom light-blue frame is never tinted by CSS multiply"
      );
      assert.equal(
        pres.resolveImageMixBlendMode(
          { backgroundMode: "gradient", backgroundGradient: "linear-gradient(135deg, #fbf8ef 0%, #f3e7c4 100%)" },
          { isMobile: false, sectionBackground: "#ffffff" }
        ),
        "normal",
        "Transparent PNG inside gradient frame is never tinted by CSS multiply"
      );
      assert.equal(
        pres.resolveImageMixBlendMode(
          { backgroundMode: "theme", themeBackground: "warm-cream" },
          { isMobile: false, sectionBackground: "#ffffff" }
        ),
        "normal",
        "Transparent PNG inside tinted website theme frame is never tinted by CSS multiply"
      );

      // All 10 controls: Object Fit (cover / contain / natural) & Image Frame Position (margin-inline override)
      const coverStyle = pres.resolveImagePresentationStyle(
        { objectFit: "cover", desktopOffsetX: 10, desktopOffsetY: -10, desktopScale: 110 },
        { isMobile: false, defaultFit: "contain", sectionBackground: "#000000" }
      );
      assert.equal(coverStyle?.objectFit, "cover");
      assert.equal(coverStyle?.width, "100%");
      assert.equal(coverStyle?.height, "100%");
      assert.equal(coverStyle?.objectPosition, "60% 40%");

      const leftPosStyle = pres.resolveImagePresentationStyle(
        { framePosition: "bottom-left", desktopWidthPct: 75 },
        { isMobile: false, defaultFit: "contain", sectionBackground: "#000000" }
      );
      assert.equal(leftPosStyle?.marginLeft, 0);
      assert.equal(leftPosStyle?.marginRight, "auto");
      assert.equal(leftPosStyle?.objectPosition, "left bottom");

      const rightPosStyle = pres.resolveImagePresentationStyle(
        { framePosition: "top-right", desktopWidthPct: 75 },
        { isMobile: false, defaultFit: "contain", sectionBackground: "#000000" }
      );
      assert.equal(rightPosStyle?.marginLeft, "auto");
      assert.equal(rightPosStyle?.marginRight, 0);
      assert.equal(rightPosStyle?.objectPosition, "right top");

      const naturalStyle = pres.resolveImagePresentationStyle(
        { objectFit: "natural" },
        { isMobile: false, defaultFit: "contain", sectionBackground: "#000000" }
      );
      assert.equal(naturalStyle?.objectFit, "none");

      // Settings survive image replacement while stale cutout/backdrop metadata from old asset is cleared
      const replacedPres = pres.preservePresentationOnImageReplace(
        {
          backgroundMode: "transparent",
          backgroundPaddingPx: 12,
          framePosition: "bottom",
          desktopScale: 115,
          desktopOffsetX: 4,
          desktopOffsetY: -6,
          mobileBackgroundMode: "inherit",
          mobileScale: 105,
          objectFit: "contain",
          backdropBlend: "cutout",
          originalImageUrl: "https://example.com/old-opaque.jpg",
          processedImageUrl: "https://example.com/old-cutout.png",
          detectedBackdropHex: "#ffffff",
        },
        "https://example.com/new-iphone-18-pro-transparent.png"
      );
      assert.equal(replacedPres?.backgroundMode, "transparent", "backgroundMode survives image replacement");
      assert.equal(replacedPres?.backgroundPaddingPx, 12, "padding survives image replacement");
      assert.equal(replacedPres?.framePosition, "bottom", "framePosition survives image replacement");
      assert.equal(replacedPres?.desktopScale, 115, "desktopScale survives image replacement");
      assert.equal(replacedPres?.desktopOffsetX, 4, "desktopOffsetX survives image replacement");
      assert.equal(replacedPres?.desktopOffsetY, -6, "desktopOffsetY survives image replacement");
      assert.equal(replacedPres?.mobileBackgroundMode, "inherit", "mobileBackgroundMode survives image replacement");
      assert.equal(replacedPres?.mobileScale, 105, "mobileScale survives image replacement");
      assert.equal(replacedPres?.objectFit, "contain", "objectFit survives image replacement");
      assert.equal(replacedPres?.processedImageUrl, undefined, "Stale cutout URL cleared on replacement");
      assert.equal(replacedPres?.originalImageUrl, undefined, "Stale original URL cleared on replacement");
      assert.equal(replacedPres?.detectedBackdropHex, undefined, "Stale detected hex cleared on replacement");
      assert.equal(replacedPres?.backdropBlend, undefined, "Stale cutout blend cleared on replacement");

      // PNG binary signature detection preserves image/png even when file.type is empty
      const pngMagic = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
      const pngFileNoType = new File([pngMagic], "iphone-18-pro-transparent.png", { type: "" });
      const detectedPngMime = await cmsRepo.detectVerifiedImageMime(pngFileNoType);
      assert.equal(detectedPngMime, "image/png", "PNG magic bytes always resolve to image/png even with empty file.type");

      // iPhone 18 Pro hero draft & publish persistence round-trip leaves Slide #2 untouched
      const mergedIphone = cmsRepo.mergeIphonePageWithDefaults({
        iphoneDesignVersion: 1,
        heroGallery: {
          autoplayMs: 6500,
          slides: [
            {
              id: "hero-slide-iphone-18-pro",
              tabLabel: "iPhone 18 Pro",
              theme: "dark",
              eyebrow: "New Flagship",
              title: "iPhone 18 Pro",
              subtitle: "Pro further.",
              image: "https://example.com/iphone-18-pro-transparent.png",
              alt: "iPhone 18 Pro transparent",
              buyLabel: "Buy",
              buyTo: "/shop/buy-iphone/iphone-18-pro",
              learnMoreLabel: "Learn more",
              learnMoreTo: "/iphone/iphone-18-pro",
              visible: true,
              order: 0,
              imagePresentation: replacedPres,
            },
            {
              id: "hero-slide-iphone-duo",
              tabLabel: "iPhone Duo",
              theme: "light",
              eyebrow: "New Foldable",
              title: "iPhone Duo",
              subtitle: "Hello, hello.",
              image: "/products/iphone-redesign/hero-iphone-duo.webp",
              alt: "iPhone Duo",
              buyLabel: "Buy",
              buyTo: "/shop/buy-iphone/iphone-duo",
              learnMoreLabel: "Learn more",
              learnMoreTo: "/iphone/iphone-duo",
              visible: true,
              order: 1,
              imagePresentation: { backgroundMode: "white" },
            },
          ],
        },
      });
      assert.equal(mergedIphone.heroGallery.slides[0].imagePresentation?.backgroundMode, "transparent");
      assert.equal(mergedIphone.heroGallery.slides[0].imagePresentation?.desktopScale, 115);
      assert.equal(mergedIphone.heroGallery.slides[0].imagePresentation?.mobileBackgroundMode, "inherit");
      assert.equal(mergedIphone.heroGallery.slides[1].imagePresentation?.backgroundMode, "white", "Other slides remain untouched");
      assert.equal(
        mergedIphone.heroGallery.slides[0].image,
        "https://example.com/iphone-18-pro-transparent.png",
        "Custom uploaded Supabase/https URLs are never overwritten by legacy local asset upgrade map"
      );
      assert.equal(
        mergedIphone.heroGallery.slides[1].image,
        "/products/iphone-redesign/hero-iphone-duo-clean.png",
        "Legacy local built-in hero-iphone-duo.webp upgrades cleanly to transparent PNG"
      );
    }

    // =========================================================================
    // 11. Reusable Automatic Background-Matching Engine (all 5 upload scenarios)
    // =========================================================================
    {
      // 11a. Transparent PNG & Transparent WebP on Black (#000000), White (#ffffff), and Custom Gold (#d8a72d)
      const transparentBuf = createSyntheticProductBuffer({
        bg: [0, 0, 0, 0],
        product: [90, 31, 44, 255],
      });
      const transparentAnalysis = proc.analyzeBackdropFromPixels(
        transparentBuf.data,
        transparentBuf.width,
        transparentBuf.height
      );
      for (const secBg of ["#000000", "#ffffff", "#d8a72d"]) {
        const plan = autoMatch.evaluateAutoBackgroundMatch({
          analysis: transparentAnalysis,
          sectionBackground: secBg,
          previousPresentation: {
            desktopScale: 112,
            desktopOffsetY: -4,
            backgroundMode: "white",
            backdropBlend: "cutout",
            originalImageUrl: "https://example.com/old.jpg",
            processedImageUrl: "https://example.com/old-cutout.png",
            detectedBackdropHex: "#ffffff",
          },
          destinationLabel: "iPhone 18 Pro Hero",
        });
        assert.equal(plan.kind, "transparent-asset");
        assert.equal(plan.mismatchDetected, false);
        assert.equal(plan.suggestCutoutPreview, false);
        assert.equal(plan.recommendedPatch.backgroundMode, "inherit");
        assert.equal(plan.recommendedPatch.backdropBlend, "none");

        const applied = autoMatch.applyAutoBackgroundMatchToPresentation(
          {
            desktopScale: 112,
            desktopOffsetY: -4,
            backgroundMode: "white",
            backdropBlend: "cutout",
            originalImageUrl: "https://example.com/old.jpg",
            processedImageUrl: "https://example.com/old-cutout.png",
            detectedBackdropHex: "#ffffff",
          },
          plan,
          "https://example.com/new-transparent.webp"
        );
        assert.equal(applied?.backgroundMode, undefined, "Transparent asset resets forced white frame back to inherit");
        assert.equal(applied?.desktopScale, 112, "Existing scale preserved on transparent upload");
        assert.equal(applied?.desktopOffsetY, -4, "Existing vertical position preserved on transparent upload");
        assert.equal(applied?.processedImageUrl, undefined, "Stale cutout URL cleared");
        assert.equal(applied?.detectedBackdropHex, undefined, "Stale detected hex cleared");
      }

      // WebP RIFF/WEBP binary signature resolves to image/webp even when file.type is empty
      const webpMagic = new Uint8Array([
        0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00,
        0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c,
      ]);
      const webpFileNoType = new File([webpMagic], "iphone-transparent.webp", { type: "" });
      const detectedWebpMime = await cmsRepo.detectVerifiedImageMime(webpFileNoType);
      assert.equal(detectedWebpMime, "image/webp", "WebP RIFF/WEBP magic bytes always resolve to image/webp");

      // 11b. Exact surface match (#F5F5F7 photo on #F5F5F7 section) -> blends naturally without multiply darkening
      const lightGreyBuf = createSyntheticProductBuffer({
        bg: [245, 245, 247, 255],
        product: [34, 40, 52, 255],
      });
      const lightGreyAnalysis = proc.analyzeBackdropFromPixels(
        lightGreyBuf.data,
        lightGreyBuf.width,
        lightGreyBuf.height
      );
      const exactPlan = autoMatch.evaluateAutoBackgroundMatch({
        analysis: lightGreyAnalysis,
        sectionBackground: "#f5f5f7",
      });
      assert.equal(exactPlan.kind, "exact-surface-match");
      assert.equal(exactPlan.mismatchDetected, false);
      assert.equal(exactPlan.recommendedPatch.backdropBlend, "none");

      // Tightened 0.96 luminance threshold: #f5f5f7 JPEG in "auto" blend mode does NOT darken pastel pearl tile
      assert.equal(
        pres.resolveImageMixBlendMode(
          { backdropBlend: "auto", detectedBackdropHex: "#f5f5f7" },
          { isMobile: false, sectionBackground: "linear-gradient(180deg, #eceef2 0%, #f7f7f9 100%)" }
        ),
        "normal",
        "Light-grey #f5f5f7 backdrop must NOT trigger CSS multiply darkening on pastel tiles"
      );

      // 11c. Pure white JPG on light-grey #f5f5f7 section -> lossless white-on-light-blend
      const whiteBuf = createSyntheticProductBuffer({
        bg: [255, 255, 255, 255],
        product: [34, 40, 52, 255],
      });
      const whiteAnalysis = proc.analyzeBackdropFromPixels(whiteBuf.data, whiteBuf.width, whiteBuf.height);
      const whiteOnLight = autoMatch.evaluateAutoBackgroundMatch({
        analysis: whiteAnalysis,
        sectionBackground: "#f5f5f7",
      });
      assert.equal(whiteOnLight.kind, "white-on-light-blend");
      assert.equal(whiteOnLight.mismatchDetected, false);
      assert.equal(whiteOnLight.recommendedPatch.backdropBlend, "auto");
      assert.equal(whiteOnLight.suggestCutoutPreview, true);

      // 11d. White JPG on Black (#000000) Hero -> flags mismatch, preserves original, suggests cutout preview
      const whiteOnDark = autoMatch.evaluateAutoBackgroundMatch({
        analysis: whiteAnalysis,
        sectionBackground: "#000000",
        destinationLabel: "iPhone 18 Pro Hero",
      });
      assert.equal(whiteOnDark.kind, "mismatched-solid-backdrop");
      assert.equal(whiteOnDark.mismatchDetected, true);
      assert.equal(whiteOnDark.suggestCutoutPreview, true);
      assert.equal(whiteOnDark.recommendedPatch.backdropBlend, "none", "Never silently applies multiply on dark surface");

      // 11e. Coloured (#FDE68A amber) JPG on White (#ffffff) section -> flags mismatch & suggests preview
      const coloredBuf = createSyntheticProductBuffer({
        bg: [253, 230, 138, 255], // #fde68a
        product: [30, 34, 42, 255],
      });
      const coloredAnalysis = proc.analyzeBackdropFromPixels(coloredBuf.data, coloredBuf.width, coloredBuf.height);
      const coloredOnWhite = autoMatch.evaluateAutoBackgroundMatch({
        analysis: coloredAnalysis,
        sectionBackground: "#ffffff",
      });
      assert.equal(coloredOnWhite.kind, "mismatched-solid-backdrop");
      assert.equal(coloredOnWhite.mismatchDetected, true);
      assert.equal(coloredOnWhite.suggestCutoutPreview, true);
      assert.equal(coloredOnWhite.detectedBackdropHex, "#fde68a");

      // 11f. Complex photographic scene -> honestly declines automatic background removal
      const complexBuf = createComplexSceneBuffer(80, 80);
      const complexAnalysis = proc.analyzeBackdropFromPixels(complexBuf.data, complexBuf.width, complexBuf.height);
      const complexPlan = autoMatch.evaluateAutoBackgroundMatch({
        analysis: complexAnalysis,
        sectionBackground: "#000000",
      });
      assert.equal(complexPlan.kind, "complex-photo");
      assert.equal(complexPlan.suggestCutoutPreview, false);
      assert.equal(complexPlan.recommendedPatch.backdropBlend, "none");

      // 11g. autoBackgroundMatch: false opt-out persists across save/load while default true stays compact
      assert.equal(
        pres.sanitizeImagePresentationForStorage({ autoBackgroundMatch: false })?.autoBackgroundMatch,
        false,
        "Explicit autoBackgroundMatch: false persists in storage"
      );
      assert.equal(
        pres.sanitizeImagePresentationForStorage({ autoBackgroundMatch: true }),
        undefined,
        "Default autoBackgroundMatch: true stays compact without polluting untouched records"
      );

      // 11h. Non-destructive upgrade map upgrades legacy iPhone assets while leaving custom URLs intact
      const upgraded = cmsRepo.mergeIphonePageWithDefaults({
        iphoneDesignVersion: 1,
        chapterNavItems: [
          {
            id: "nav-iphone-trade-in",
            label: "Trade In",
            image: "/products/iphone-redesign/nav-trade-in.webp",
            alt: "Trade in",
            to: "/sell-or-trade",
            visible: true,
            order: 0,
          },
          {
            id: "nav-custom-upload",
            label: "Custom",
            image: "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/cms-media/custom.png",
            alt: "Custom",
            to: "/iphone",
            visible: true,
            order: 1,
          },
        ],
        whyShopSection: {
          heading: "Why",
          actionLabel: "Shop",
          actionTo: "/shop/buy-iphone",
          cards: [
            {
              id: "why-iphone-repairs",
              eyebrow: "Repairs",
              title: "iPhone Repairs",
              description: "Expert repairs",
              image: "/products/iphone-redesign/why-repairs.webp",
              alt: "Repairs",
              actionStyle: "modal",
              actionLabel: "Book",
              actionTo: "/repairs",
              visible: true,
              order: 0,
            },
          ],
        },
        essentialsSection: {
          heading: "Essentials",
          actionLabel: "All",
          actionTo: "/accessories",
          cards: [
            {
              id: "essential-iphone-charging",
              title: "Charging",
              description: "Fast charging",
              buyLabel: "Buy",
              buyTo: "/accessories",
              image: "/products/iphone-redesign/essentials-charging.webp",
              alt: "Charging",
              visible: true,
              order: 0,
            },
          ],
        },
      });
      assert.equal(upgraded.chapterNavItems[0].image, "/products/iphone-redesign/nav-trade-in-clean.png");
      assert.equal(
        upgraded.chapterNavItems[1].image,
        "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/cms-media/custom.png"
      );
      assert.equal(upgraded.whyShopSection.cards[0].image, "/products/iphone-redesign/why-repairs-clean.png");
      assert.equal(upgraded.essentialsSection.cards[0].image, "/products/iphone-redesign/essentials-charging-clean.png");
    }

    // =========================================================================
    // 12. Store Page Adaptive Card Contrast & Image Sharpness Safeguards
    // =========================================================================
    {
      // 12a. Dark MacBook Pro photo inside an `is-light` lavender card -> automatically switches to white ink with NO dark haze over the laptop
      const darkMacBookBuf = createSyntheticProductBuffer({
        bg: [12, 12, 16, 255],
        product: [28, 30, 36, 255],
      });
      const darkTopAnalysis = storeContrast.analyzeCardOverlayRegionFromPixels(
        darkMacBookBuf.data,
        darkMacBookBuf.width,
        darkMacBookBuf.height,
        { fallbackBgHex: "#dcc0f6" }
      );
      const macBookContrast = storeContrast.resolveAdaptiveOverlayCardContrast({
        configuredTheme: "light",
        backgroundColor: "#dcc0f6",
        hasOverlayImage: true,
        regionAnalysis: darkTopAnalysis,
      });
      assert.equal(macBookContrast.effectiveTheme, "dark", "Dark MacBook Pro photo overrides is-light to white ink");
      assert.equal(macBookContrast.scrimStrength, "none", "Clean dark studio photo must NOT be hazed by a dark scrim");

      // 12b. White JPG photo (AirPods Pro 3 / Apple Watch Series 12 / iPhone Duo / iPad Air) -> dark ink with ZERO white fog scrim
      const whiteJpgBuf = createSyntheticProductBuffer({
        bg: [255, 255, 255, 255],
        product: [32, 34, 38, 255],
      });
      const whiteTopAnalysis = storeContrast.analyzeCardOverlayRegionFromPixels(
        whiteJpgBuf.data,
        whiteJpgBuf.width,
        whiteJpgBuf.height,
        { fallbackBgHex: "#5e102a" }
      );
      const airpodsContrast = storeContrast.resolveAdaptiveOverlayCardContrast({
        configuredTheme: "dark",
        backgroundColor: "#5e102a",
        hasOverlayImage: true,
        regionAnalysis: whiteTopAnalysis,
      });
      assert.equal(airpodsContrast.effectiveTheme, "light", "White JPG inside is-dark card switches to crisp dark ink");
      assert.equal(airpodsContrast.scrimStrength, "none", "Clean studio photo with dark product below top text band must NOT trigger a white washout scrim");
      assert.equal(airpodsContrast.scrimCss, undefined, "Clean studio photo must have zero overlay scrim CSS");

      // 12c. Mixed/busy photo directly behind top 25% text (e.g. Dome Pillar 2 Showroom) -> compact text-header scrim only
      const busyData = new Uint8ClampedArray(80 * 80 * 4);
      for (let y = 0; y < 80; y++) {
        for (let x = 0; x < 80; x++) {
          const i = (y * 80 + x) * 4;
          const dark = (x + y) % 2 === 0;
          busyData[i] = dark ? 24 : 238;
          busyData[i + 1] = dark ? 28 : 240;
          busyData[i + 2] = dark ? 34 : 244;
          busyData[i + 3] = 255;
        }
      }
      const busyAnalysis = storeContrast.analyzeCardOverlayRegionFromPixels(busyData, 80, 80, {
        fallbackBgHex: "#78d2f6",
      });
      const showroomContrast = storeContrast.resolveAdaptiveOverlayCardContrast({
        configuredTheme: "light",
        backgroundColor: "#78d2f6",
        hasOverlayImage: true,
        regionAnalysis: busyAnalysis,
      });
      assert.equal(showroomContrast.scrimStrength, "strong", "Genuinely busy top text strip activates compact readability scrim");
      assert.ok(showroomContrast.scrimCss, "Genuinely busy top text strip includes compact scrim CSS");

      // 12d. Synchronous fallback for dark solid card backgroundColor (#08080c iPhone Duo) sets ink without adding fog
      const syncDarkBg = storeContrast.resolveAdaptiveOverlayCardContrast({
        configuredTheme: "light",
        backgroundColor: "#08080c",
        hasOverlayImage: true,
        regionAnalysis: null,
      });
      assert.equal(syncDarkBg.effectiveTheme, "dark", "Dark solid backgroundColor immediately overrides is-light");
      assert.equal(syncDarkBg.reason, "solid-bg-override");
      assert.equal(syncDarkBg.scrimStrength, "none", "Fallback must not cover product photography with fog");

      // 12e. Store CSS caps readability scrim strictly to top header zone (never 58%/66% over devices)
      const storeCssSrc = await readFile(path.join(projectRoot, "src/styles/store.css"), "utf8");
      assert.ok(storeCssSrc.includes("max-height: 148px"), "Readability scrim capped strictly to top copy zone");
      assert.equal(storeCssSrc.includes("height: 66%"), false, "66% full-card washout scrim is completely removed");

      // 12f. Lossless PNG-first cutout export preserves sharpness and alpha fidelity
      const processorSrc = await readFile(path.join(projectRoot, "src/cms/imageBackgroundProcessor.ts"), "utf8");
      assert.ok(processorSrc.includes('imageSmoothingQuality = "high"'), "High-quality resampling enabled for canvas scaling");
      assert.ok(processorSrc.includes('let blob = await toBlobAsync("image/png")'), "Cutout export prefers lossless PNG before lossy WebP");

      // 12g. Smart light-strip blend prevents off-white/grey PNG darkening while dissolving pure #FFFFFF JPEGs
      const greyStripBuf = createSyntheticProductBuffer({ bg: [245, 245, 247, 255], product: [30, 34, 42, 255] });
      const greyStripAnalysis = proc.analyzeBackdropFromPixels(greyStripBuf.data, greyStripBuf.width, greyStripBuf.height);
      assert.equal(
        storeContrast.resolveSmartLightStripBlend(greyStripAnalysis),
        "normal",
        "Light-grey #F5F5F7 strip icon must NOT darken under multiply"
      );
      const pureWhiteBuf = createSyntheticProductBuffer({ bg: [255, 255, 255, 255], product: [30, 34, 42, 255] });
      const pureWhiteAnalysis = proc.analyzeBackdropFromPixels(pureWhiteBuf.data, pureWhiteBuf.width, pureWhiteBuf.height);
      assert.equal(
        storeContrast.resolveSmartLightStripBlend(pureWhiteAnalysis),
        "multiply",
        "Pure #FFFFFF JPEG strip icon dissolves naturally via multiply"
      );
      const transparentStripBuf = createSyntheticProductBuffer({ bg: [0, 0, 0, 0], product: [30, 34, 42, 255] });
      const transparentStripAnalysis = proc.analyzeBackdropFromPixels(
        transparentStripBuf.data,
        transparentStripBuf.width,
        transparentStripBuf.height
      );
      assert.equal(
        storeContrast.resolveSmartLightStripBlend(transparentStripAnalysis),
        "normal",
        "Transparent PNG strip icon preserves alpha with normal blend"
      );
    }

    // =========================================================================
    // 13. Website-Wide Image Background Unification & Non-Destructive Cutout Manifest
    // =========================================================================
    {
      const manifest = await bundle(
        path.join(projectRoot, "src/cms/transparentAssetManifest.ts"),
        path.join(outdir, "transparentAssetManifest.mjs")
      );
      const { access } = await import("node:fs/promises");
      const entries = Object.entries(manifest.TRANSPARENT_ASSET_MAP);
      assert.ok(entries.length >= 430, `Expected >=430 verified studio cutouts in manifest, got ${entries.length}`);

      // Verify the 10 silver/white-eroded or multi-object damaged cutouts are excluded so intact originals render
      const excludedDamagedOriginals = [
        "/products/colors/macbook-pro/silver-lid.webp",
        "/products/colors/ipad-pro/silver-13-m5.jpg",
        "/products/colors/ipad-pro/silver-11-m4.jpg",
        "/products/colors/ipad-pro/silver-11-m2.jpg",
        "/products/colors/ipad-pro/silver-129-m2.jpg",
        "/products/colors/ipad-standard/silver-a16.jpg",
        "/products/colors/ipad-standard/silver-10th.jpg",
        "/products/colors/ipad-mini-6/starlight-studio.jpg",
        "/products/mac-redesign/essentials-mac-accessories.webp",
        "/products/accessories-redesign/prod-60w-cable.webp",
        "/products/accessories-redesign/prod-usbc-cable.webp",
        "/products/homepage/mac-mini.jpg",
      ];
      for (const origUrl of excludedDamagedOriginals) {
        assert.equal(
          manifest.TRANSPARENT_ASSET_MAP[origUrl],
          undefined,
          `Damaged silver/white cutout must stay unmapped so intact asset renders: ${origUrl}`
        );
      }

      // Verify every bundled cutout AND its untouched original source file exist on disk
      for (const [origUrl, cutoutUrl] of entries) {
        assert.ok(cutoutUrl.startsWith("/products/cutouts/") && cutoutUrl.endsWith(".png"), `Valid cutout path: ${cutoutUrl}`);
        assert.ok(!origUrl.includes("/learn-more-editorial/"), `Editorial lifestyle photo must NOT be in studio cutout map: ${origUrl}`);
        assert.ok(!origUrl.includes("/store-redesign/"), `Store vibrant card must NOT be in studio cutout map: ${origUrl}`);
        await access(path.join(projectRoot, "public", origUrl));
        await access(path.join(projectRoot, "public", cutoutUrl));
      }

      // Verify resolveEffectiveImageUrl upgrades opaque studio assets non-destructively while honoring Admin overrides
      const darkStudioSample = "/products/colors/iphone-18-pro/deep-burgundy-studio.jpg";
      const expectedCutout = "/products/cutouts/colors/iphone-18-pro/deep-burgundy-studio.png";
      assert.equal(
        pres.resolveEffectiveImageUrl(darkStudioSample),
        expectedCutout,
        "Default resolution maps bundled studio asset to transparent PNG cutout"
      );
      assert.equal(
        pres.resolveEffectiveImageUrl(darkStudioSample, { backdropBlend: "none" }),
        darkStudioSample,
        "Admin explicit Original (backdropBlend: none) preserves raw original asset"
      );
      assert.equal(
        pres.resolveEffectiveImageUrl(darkStudioSample, { objectFit: "cover" }),
        darkStudioSample,
        "Full-bleed cover fit preserves original composition untouched"
      );
      assert.equal(
        pres.resolveEffectiveImageUrl(darkStudioSample, {
          backdropBlend: "cutout",
          originalImageUrl: darkStudioSample,
          processedImageUrl: "https://example.com/admin-custom-cutout.png",
        }),
        "https://example.com/admin-custom-cutout.png",
        "Admin custom cutout always takes priority over bundled cutout"
      );
      assert.equal(
        manifest.resolveOriginalFromBundledCutout(expectedCutout),
        darkStudioSample,
        "Original asset URL is cleanly recoverable from any bundled cutout"
      );

      // Verify indiscriminate stylesheet `mix-blend-mode: multiply` rules are eliminated across active public CSS
      const activeCssFiles = [
        "src/styles/store.css",
        "src/styles/iphone-page.css",
        "src/styles/watch-page.css",
        "src/styles/airpods-page.css",
        "src/styles/accessories-page.css",
        "src/styles/apple-shop-experience.css",
        "src/styles/iphone-showcase.css",
        "src/styles/mobile-premium.css",
      ];
      for (const cssFile of activeCssFiles) {
        const cssText = await readFile(path.join(projectRoot, cssFile), "utf8");
        assert.equal(
          /mix-blend-mode:\s*multiply/i.test(cssText),
          false,
          `${cssFile} must not apply indiscriminate mix-blend-mode: multiply`
        );
      }
    }

    // =========================================================================
    // 14. Media Hygiene Remediation, Product Proportions, Reveal Persistence & White-Subject Guardrails
    // =========================================================================
    {
      const hygiene = await bundle(
        path.join(projectRoot, "src/cms/mediaHygiene.ts"),
        path.join(outdir, "mediaHygiene.mjs")
      );
      const props = await bundle(
        path.join(projectRoot, "src/utils/productImageProportions.ts"),
        path.join(outdir, "productImageProportions.mjs")
      );
      const { access, stat } = await import("node:fs/promises");

      // 14a. Every remediated replacement asset exists on disk and is non-empty
      assert.ok(
        hygiene.MEDIA_HYGIENE_REMEDIATION_ENTRIES.length >= 14,
        "Media hygiene manifest covers all verified defective assets"
      );
      for (const entry of hygiene.MEDIA_HYGIENE_REMEDIATION_ENTRIES) {
        const abs = path.join(projectRoot, "public", entry.replacementUrl);
        await access(abs);
        const info = await stat(abs);
        assert.ok(info.size > 4096, `Clean replacement asset ${entry.replacementUrl} must be a valid image (${info.size} bytes)`);
      }

      // Original Instant Cash Buyout asset is preserved untouched alongside the derived clean file
      await access(path.join(projectRoot, "public/products/store-redesign/bento-sell-cash-yellow.webp"));
      await access(path.join(projectRoot, "public/products/store-redesign/bento-sell-cash-yellow-clean.png"));

      // 14b. Contaminated URLs resolve non-destructively while brand-new clean Admin URLs pass through untouched
      assert.equal(
        pres.resolveEffectiveImageUrl(
          "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/product-images/media/storefront/1796635271869-iphone-18-pro-max-telcel-256-gb-plata.jpg"
        ),
        "/products/cutouts/colors/iphone-18-pro/light-blue-studio.png",
        "Spanish Telcel iPhone photo remediates to clean transparent iPhone 18 Pro cutout"
      );
      assert.equal(
        pres.resolveEffectiveImageUrl("/products/store-redesign/bento-sell-cash-yellow.webp"),
        "/products/store-redesign/bento-sell-cash-yellow-clean.png",
        "Instant Cash Buyout resolves to derived badge-free artwork"
      );
      assert.equal(
        pres.resolveEffectiveImageUrl(
          "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/product-images/apple-magic-trackpad/1792264590313-high-speed-magnetic-wireless-charger-for-apple-watch-all-smart-watch-usb-c-cable.jpg"
        ),
        "/products/cutouts/accessories-redesign/prod-trackpad.png",
        "Wrong Apple Watch charger URL on Magic Trackpad remediates to clean Magic Trackpad cutout"
      );
      const brandNewAdminUrl =
        "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/product-images/media/storefront/9999999-clean-future-upload.png";
      assert.equal(
        pres.resolveEffectiveImageUrl(brandNewAdminUrl),
        brandNewAdminUrl,
        "Future clean Admin uploads pass through media hygiene untouched"
      );

      // 14c. Precomposed full-bleed Store backdrops vs isolated studio uploads
      assert.equal(
        hygiene.isPrecomposedStoreEditorialBackdrop("/products/store-redesign/bento-sell-cash-yellow-clean.png"),
        true
      );
      assert.equal(
        hygiene.isPrecomposedStoreEditorialBackdrop(
          "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/product-images/media/storefront/1796639397535-apple-accessories-for-apple-watch-iphone-ipad-ipod-and-mac-a.jpg"
        ),
        false,
        "Uploaded blue iPhone case uses dedicated non-overlapping two-zone stage"
      );
      assert.equal(
        hygiene.isPrecomposedStoreEditorialBackdrop(
          "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/product-images/media/storefront/1796639544802-buy-bulk-gift-cards.jpg"
        ),
        false,
        "Special Offers colourful artwork uses dedicated non-overlapping two-zone stage"
      );

      // 14d. Alt-text hygiene removes retail/foreign noise
      assert.equal(
        hygiene.sanitizeProductAltText("Apple Watch Ultra 4 | | S | AT&T | 2026) | Black | Best Buy", "Apple Watch Ultra 4"),
        "Apple Watch Ultra 4"
      );
      assert.equal(
        hygiene.sanitizeProductAltText("iPad Page - Explorez la gamme iPad", "Compare"),
        "Compare"
      );
      assert.equal(
        hygiene.sanitizeProductAltText("Flagship iPhones with GH₵ coin badge on butter yellow", "Instant Cash Buyout"),
        "Instant Cash Buyout"
      );

      // 14e. Product-family proportions prevent uniform distortion across product types
      const chargerProf = props.getProductImageProportionProfile({ slug: "apple-20w-usb-c-power-adapter", name: "20W USB-C Power Adapter" });
      const keyboardProf = props.getProductImageProportionProfile({ slug: "magic-keyboard-for-ipad", name: "Magic Keyboard for iPad" });
      const pencilProf = props.getProductImageProportionProfile({ slug: "apple-pencil-pro", name: "Apple Pencil Pro" });
      const watchProf = props.getProductImageProportionProfile({ slug: "apple-watch-series-12", name: "Apple Watch Series 12" });
      const caseProf = props.getProductImageProportionProfile({ slug: "apple-magsafe-iphone-case", name: "iPhone MagSafe Silicone Case" });
      assert.equal(chargerProf.archetype, "charger");
      assert.equal(keyboardProf.archetype, "keyboard");
      assert.equal(pencilProf.archetype, "pencil");
      assert.equal(watchProf.archetype, "watch");
      assert.equal(caseProf.archetype, "case");
      assert.ok(chargerProf.cardMaxWidthPct < keyboardProf.cardMaxWidthPct, "Chargers render more compact horizontally than keyboards");
      assert.ok(watchProf.latestMaxHeightPx <= 220, "Apple Watch stays proportionally capped in The latest cards");

      // 14f. Motion reveal persistence (data-bsg-revealed) & white-subject cutout guardrails
      const motionSrc = await readFile(path.join(projectRoot, "src/motion/useSiteMotion.ts"), "utf8");
      const motionCss = await readFile(path.join(projectRoot, "src/styles/apple-interactions.css"), "utf8");
      assert.ok(motionSrc.includes('dataset.bsgRevealed = "true"'), "useSiteMotion persists reveal via data-bsg-revealed");
      assert.ok(motionCss.includes('[data-bsg-reveal][data-bsg-revealed="true"]'), "CSS honors data-bsg-revealed across React className updates");
      const unifiedSrc = await readFile(path.join(projectRoot, "src/cms/unifiedProductCutout.ts"), "utf8");
      assert.ok(unifiedSrc.includes("surfaceDelta <= 1.5"), "Runtime cutout skips already-matching solid light surfaces");
      assert.ok(unifiedSrc.includes("validateCutoutQuality("), "Runtime cutout runs structural validation before state swap");
      assert.ok(unifiedSrc.includes("detectCroppedCompositeBorders("), "Runtime cutout rejects cropped multi-edge composites");
      assert.ok(unifiedSrc.includes("stripDetachedBorderHairlines("), "Runtime cutout cleans detached 1-3px frame hairlines");
      assert.ok(unifiedSrc.includes("computeSafeTrimBounds("), "Runtime cutout trims excess transparent margin padding");
      assert.ok(unifiedSrc.includes("pre.decode()"), "Runtime cutout pre-decodes blob PNGs before swapping React state");
    }

    // =========================================================================
    // 15. Hardened Cutout Quality Gate, Composite Protection & Store Card Fixes
    // =========================================================================
    {
      const unified = await bundle(
        path.join(projectRoot, "src/cms/unifiedProductCutout.ts"),
        path.join(outdir, "unifiedProductCutout.mjs")
      );
      const manifest = await bundle(
        path.join(projectRoot, "src/cms/transparentAssetManifest.ts"),
        path.join(outdir, "transparentAssetManifestCheck.mjs")
      );
      const { access } = await import("node:fs/promises");

      // 15a. Clean derived Store studio assets exist on disk and are recognized as transparent studio PNGs
      const derivedAssets = [
        "/products/store-redesign/mac-mini-studio-clean.png",
        "/products/store-redesign/iphone-duo-studio-clean.png",
        "/products/store-redesign/macbook-air-studio-clean.png",
        "/products/store-redesign/watch-series-12-studio-clean.png",
        "/products/store-redesign/macbook-pro-14-studio-clean.png",
      ];
      for (const assetPath of derivedAssets) {
        await access(path.join(projectRoot, "public", assetPath));
        assert.equal(
          manifest.isBundledTransparentCutout(assetPath),
          true,
          `Derived studio PNG bypasses redundant runtime cutout: ${assetPath}`
        );
      }

      // 15b. Verified Store remediations resolve cleanly without overwriting originals
      assert.equal(
        pres.resolveEffectiveImageUrl(
          "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/product-images/media/storefront/1796636604210-apple-mac-mini.jpg"
        ),
        "/products/store-redesign/mac-mini-studio-clean.png",
        "Fragmented Mac mini desk flat-lay resolves to clean standalone M4 Mac mini"
      );
      assert.equal(
        pres.resolveEffectiveImageUrl(
          "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/product-images/media/storefront/1796635938544-iphone-duo.jpg"
        ),
        "/products/store-redesign/iphone-duo-studio-clean.png",
        "Severed-hand iPhone Duo collage resolves to coherent Space Black iPhone Duo studio PNG"
      );
      assert.equal(
        pres.resolveEffectiveImageUrl(
          "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/product-images/media/storefront/1796636099824-apple-airpods-pro-3-wireless-earbuds-with-active-noise-cance.jpg"
        ),
        "/products/cutouts/story/airpods-pro-3-apple.png",
        "Over-erased AirPods Pro 3 resolves to verified complete AirPods Pro 3 + case PNG"
      );
      assert.equal(
        pres.resolveEffectiveImageUrl(
          "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/product-images/media/storefront/1796636479192-online-shopping-department-store-for-womens-mens-kids-clothi.jpg"
        ),
        "/products/store-redesign/macbook-air-studio-clean.png",
        "Undersized whitespace-padded MacBook Air resolves to tight Sky Blue studio PNG"
      );
      assert.equal(
        pres.resolveEffectiveImageUrl(
          "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/product-images/media/storefront/1796944686047-3.jpg"
        ),
        "/products/store-redesign/editorial-featured-red.webp",
        "Eroded soft-gradient Featured Picks red photo resolves to art-directed crimson banner"
      );
      assert.equal(
        pres.resolveEffectiveImageUrl(
          "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/product-images/apple-35w-dual-usb-c-power-adapter/1792580308250-apple-20w-usb-c-power-adapter.jpg"
        ),
        "/products/cutouts/accessories-redesign/prod-35w.png",
        "Wrong 20W image on 35W Dual Adapter resolves to genuine 35W Dual Adapter cutout"
      );

      // 15c. Deep emerald #1f7d55 (iPad Air card) resolves dark -> crisp white typography; pastels stay light
      assert.equal(proc.isDarkCssSurface("#1f7d55"), true, "Deep emerald #1f7d55 uses crisp white text");
      for (const pastel of ["#f8c6db", "#a8c4f4", "#dcc0f6", "#dfe9a8", "#fccce0", "#ffe170"]) {
        assert.equal(proc.isDarkCssSurface(pastel), false, `Pastel card ${pastel} preserves dark ink`);
      }

      // 15d. detectCroppedCompositeBorders rejects multi-edge desk flat-lays & passes centered products
      {
        const w = 100;
        const h = 100;
        const flatLay = new Uint8ClampedArray(w * h * 4);
        for (let i = 0; i < w * h; i++) {
          flatLay[i * 4] = 205;
          flatLay[i * 4 + 1] = 202;
          flatLay[i * 4 + 2] = 197;
          flatLay[i * 4 + 3] = 255;
        }
        // Top display stand touching top edge + bottom keyboard touching bottom edge
        for (let y = 0; y < 20; y++) {
          for (let x = 30; x < 70; x++) {
            const idx = (y * w + x) * 4;
            flatLay[idx] = 35; flatLay[idx + 1] = 35; flatLay[idx + 2] = 38;
          }
        }
        for (let y = 80; y < 100; y++) {
          for (let x = 5; x < 85; x++) {
            const idx = (y * w + x) * 4;
            flatLay[idx] = 25; flatLay[idx + 1] = 25; flatLay[idx + 2] = 28;
          }
        }
        const compositeRes = unified.detectCroppedCompositeBorders(flatLay, w, h, [205, 202, 197]);
        assert.equal(compositeRes.isCroppedComposite, true, "Multi-edge cropped flat-lay is rejected");

        const centered = createSyntheticProductBuffer({ bg: [255, 255, 255, 255], product: [40, 45, 55, 255] });
        const centeredRes = unified.detectCroppedCompositeBorders(
          centered.data,
          centered.width,
          centered.height,
          [255, 255, 255]
        );
        assert.equal(centeredRes.isCroppedComposite, false, "Isolated centered studio product passes border check");
      }

      // 15e. validateCutoutQuality rejects fragmented multi-island cutouts & accepts clean single subjects
      {
        const w = 100;
        const h = 100;
        const fragmented = new Uint8ClampedArray(w * h * 4);
        const islands = [
          [10, 10, 26, 26],
          [60, 10, 76, 26],
          [10, 60, 26, 76],
          [40, 60, 56, 76],
          [70, 60, 86, 76],
        ];
        for (const [x0, y0, x1, y1] of islands) {
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const idx = (y * w + x) * 4;
              fragmented[idx] = 30; fragmented[idx + 1] = 30; fragmented[idx + 2] = 30; fragmented[idx + 3] = 255;
            }
          }
        }
        // Put opaque pixels in center too so hollow-center isn't the trigger
        for (let y = 40; y < 56; y++) {
          for (let x = 40; x < 56; x++) {
            const idx = (y * w + x) * 4;
            fragmented[idx] = 30; fragmented[idx + 1] = 30; fragmented[idx + 2] = 30; fragmented[idx + 3] = 255;
          }
        }
        const fragReport = unified.validateCutoutQuality(fragmented, w, h, {
          preservedForegroundRatio: 0.2,
          removedPixelRatio: 0.8,
          backdropLuminance: 0.95,
        });
        assert.equal(fragReport.passed, false, "Fragmented multi-island cutout is rejected");
        assert.equal(fragReport.reason, "fragmented-multi-component-cutout");

        // Clean single centered dark hardware cutout passes
        const clean = new Uint8ClampedArray(w * h * 4);
        for (let y = 20; y < 80; y++) {
          for (let x = 20; x < 80; x++) {
            const idx = (y * w + x) * 4;
            clean[idx] = 45; clean[idx + 1] = 50; clean[idx + 2] = 60; clean[idx + 3] = 255;
          }
        }
        const cleanReport = unified.validateCutoutQuality(clean, w, h, {
          preservedForegroundRatio: 0.36,
          removedPixelRatio: 0.64,
          backdropLuminance: 0.98,
        });
        assert.equal(cleanReport.passed, true, "Clean intact studio product passes cutout validation");
      }

      // 15f. stripDetachedBorderHairlines removes 1px top border line without touching interior product
      {
        const w = 60;
        const h = 60;
        const buf = new Uint8ClampedArray(w * h * 4);
        // 1px dark hairline at y=0
        for (let x = 5; x < 55; x++) {
          const idx = x * 4;
          buf[idx] = 40; buf[idx + 1] = 40; buf[idx + 2] = 40; buf[idx + 3] = 255;
        }
        // Main product centered at y=15..45
        for (let y = 15; y < 45; y++) {
          for (let x = 15; x < 45; x++) {
            const idx = (y * w + x) * 4;
            buf[idx] = 90; buf[idx + 1] = 80; buf[idx + 2] = 70; buf[idx + 3] = 255;
          }
        }
        unified.stripDetachedBorderHairlines(buf, w, h);
        assert.equal(buf[30 * 4 + 3], 0, "Detached top 1px frame hairline is removed");
        assert.equal(buf[(30 * w + 30) * 4 + 3], 255, "Interior product pixels remain untouched");
      }

      // 15g. computeSafeTrimBounds trims excess top whitespace on portrait uploads
      {
        const w = 100;
        const h = 140;
        const portrait = new Uint8ClampedArray(w * h * 4);
        // Laptop occupying bottom half only (y=75..125, x=15..85)
        for (let y = 75; y < 125; y++) {
          for (let x = 15; x < 85; x++) {
            const idx = (y * w + x) * 4;
            portrait[idx] = 60; portrait[idx + 1] = 80; portrait[idx + 2] = 110; portrait[idx + 3] = 255;
          }
        }
        const trim = unified.computeSafeTrimBounds(portrait, w, h);
        assert.equal(trim.trimmed, true, "Excess portrait whitespace triggers lossless trim");
        assert.ok(trim.sy >= 68 && trim.sh <= 62, `Top empty margin trimmed cleanly (sy=${trim.sy}, sh=${trim.sh})`);
      }
    }

    // =========================================================================
    // 16. Learn More Admin Visual Image Management Workspace & Slot Accuracy
    // =========================================================================
    {
      const lmMedia = await bundle(
        path.join(projectRoot, "src/cms/learnMoreMedia.ts"),
        path.join(outdir, "learnMoreMedia-workspace.mjs")
      );
      const lmRepo = await bundle(
        path.join(projectRoot, "src/cms/learnMoreRepository.ts"),
        path.join(outdir, "learnMoreRepository-workspace.mjs"),
        "browser"
      );

      const eligiblePages = lmRepo.getEligibleLearnMoreProducts(productCatalog.seedCatalog, []);
      const richSlugs = ["iphone-18-pro", "macbook-air", "ipad-air", "apple-watch-series-12", "gifts-they-will-love"];

      for (const slug of richSlugs) {
        const page = eligiblePages.find((p) => p.story.slug === slug);
        assert.ok(page, `Eligible Learn More page exists for ${slug}`);
        const slots = lmMedia.extractAllLearnMoreImages(page, page);
        assert.ok(
          slots.length >= 6,
          `${slug} exposes full visual image overview slots (found ${slots.length})`
        );

        // Every extracted slot has valid type, source classification, sectionNavKey, and non-empty title
        for (const s of slots) {
          assert.ok(s.id && s.sectionTitle && s.roleLabel, `${slug} slot ${s.id} has metadata`);
          assert.ok(s.imageType && s.imageTypeLabel, `${slug} slot ${s.id} has imageType classification`);
          assert.ok(
            ["builtin", "custom-upload", "override"].includes(s.assetSource),
            `${slug} slot ${s.id} has valid assetSource (${s.assetSource})`
          );
          assert.ok(s.sectionNavKey, `${slug} slot ${s.id} maps to a sectionNavKey`);
        }

        // Section navigator lists ONLY actual page sections and matches image counts
        const navItems = lmMedia.extractLearnMoreSectionNav(page, slots);
        assert.ok(navItems.length >= 3, `${slug} Section Navigator lists actual page blocks`);
        assert.equal(navItems[0].navKey, "hero", `${slug} Section Navigator starts with Hero Stage`);
        const navTotal = navItems.reduce((acc, item) => acc + item.imageCount, 0);
        assert.equal(
          navTotal,
          slots.length,
          `${slug} Section Navigator image counts sum to exact slot total (${navTotal} === ${slots.length})`
        );
      }

      // Multi-size devices (MacBook Air & iPad Air) extract sizeImages slots accurately
      const mbaPage = eligiblePages.find((p) => p.story.slug === "macbook-air");
      const mbaSlots = lmMedia.extractAllLearnMoreImages(mbaPage, mbaPage);
      assert.ok(
        mbaSlots.some((s) => s.target.field === "finishSizeImage"),
        "MacBook Air extracts finishSizeImage slots for 13-inch / 15-inch views"
      );

      // Slot-isolated mutations: replacing, alt text, fit/position, presentation, and restore original
      const proPage = eligiblePages.find((p) => p.story.slug === "iphone-18-pro");
      const proSlots = lmMedia.extractAllLearnMoreImages(proPage, proPage);
      const chapterSlot = proSlots.find((s) => s.imageType === "chapter");
      const otherChapterSlot = proSlots.find(
        (s) => s.imageType === "chapter" && s.id !== chapterSlot?.id
      );
      assert.ok(chapterSlot && otherChapterSlot, "iPhone 18 Pro has multiple chapter image slots");

      const originalChapterUrl = chapterSlot.url;
      const originalSiblingUrl = otherChapterSlot.url;
      const customUploadUrl =
        "https://kgbcytxhyqalzawkdghn.supabase.co/storage/v1/object/public/product-images/learn-more/custom-chapter-test.png";

      let updated = lmMedia.replaceLearnMoreMedia(proPage, chapterSlot.target, customUploadUrl);
      updated = lmMedia.setLearnMoreTargetAlt(updated, chapterSlot.target, "Custom edited chapter alt");
      updated = lmMedia.setLearnMoreTargetFitAndPosition(updated, chapterSlot.target, {
        fit: "cover",
        position: "center top",
      });
      updated = lmMedia.setLearnMoreTargetPresentation(updated, chapterSlot.target, {
        desktopScale: 112,
        backgroundMode: "transparent",
      });

      const updatedSlots = lmMedia.extractAllLearnMoreImages(updated, proPage);
      const updatedChapter = updatedSlots.find((s) => s.id === chapterSlot.id);
      const untouchedSibling = updatedSlots.find((s) => s.id === otherChapterSlot.id);

      assert.equal(updatedChapter?.url, customUploadUrl, "Targeted chapter slot updates URL cleanly");
      assert.equal(updatedChapter?.assetSource, "custom-upload", "Supabase upload classified as custom-upload");
      assert.equal(updatedChapter?.alt, "Custom edited chapter alt", "Targeted slot updates alt text");
      assert.equal(updatedChapter?.fit, "cover", "Targeted slot updates image fit");
      assert.equal(updatedChapter?.position, "center top", "Targeted slot updates focal position");
      assert.equal(updatedChapter?.presentation?.desktopScale, 112, "Targeted slot updates scale");
      assert.equal(updatedChapter?.presentation?.backgroundMode, "transparent", "Targeted slot updates background");
      assert.equal(
        untouchedSibling?.url,
        originalSiblingUrl,
        "Sibling chapter image slot remains 100% untouched"
      );

      // Non-destructive Restore Original returns bundled asset cleanly
      const restored = lmMedia.restoreLearnMoreTargetOriginalImage(updated, chapterSlot.target, proPage);
      assert.equal(restored.source, "bundled-default");
      assert.equal(restored.restoredUrl, originalChapterUrl);
      const postRestoreSlots = lmMedia.extractAllLearnMoreImages(restored.next, proPage);
      const postRestoreChapter = postRestoreSlots.find((s) => s.id === chapterSlot.id);
      assert.equal(postRestoreChapter?.url, originalChapterUrl, "Original built-in image restored accurately");
      assert.equal(postRestoreChapter?.assetSource, "builtin", "Restored built-in asset returns to builtin source");

      // Cutout-original restoration takes priority when a derived cutout is active
      const withCutout = lmMedia.setLearnMoreTargetPresentation(updated, chapterSlot.target, {
        originalImageUrl: customUploadUrl,
        processedImageUrl: "local-media://cutout-test-123",
        backdropBlend: "cutout",
        desktopScale: 112,
      });
      const restoredCutout = lmMedia.restoreLearnMoreTargetOriginalImage(withCutout, chapterSlot.target, proPage);
      assert.equal(restoredCutout.source, "cutout-original");
      assert.equal(restoredCutout.restoredUrl, customUploadUrl, "Cutout restores original upload before bundled default");
      assert.equal(
        lmMedia.getLearnMoreTargetPresentation(restoredCutout.next, chapterSlot.target)?.processedImageUrl,
        undefined,
        "Derived cutout metadata cleared on restore while preserving scale"
      );
      assert.equal(
        lmMedia.getLearnMoreTargetPresentation(restoredCutout.next, chapterSlot.target)?.desktopScale,
        112,
        "Scale setting preserved after restoring original upload"
      );

      // Source wiring checks for new visual workspace components
      const adminLearnMoreSrc = await readFile(
        path.join(projectRoot, "src/pages/admin/AdminLearnMorePages.tsx"),
        "utf8"
      );
      const imagePanelsSrc = await readFile(
        path.join(projectRoot, "src/components/admin/AdminLearnMoreImagePanels.tsx"),
        "utf8"
      );
      const workspacePartsSrc = await readFile(
        path.join(projectRoot, "src/components/admin/LearnMoreImageWorkspaceParts.tsx"),
        "utf8"
      );
      assert.ok(adminLearnMoreSrc.includes("LearnMoreSectionNavigator"), "AdminLearnMorePages mounts Section Navigator");
      assert.ok(adminLearnMoreSrc.includes("extractLearnMoreSectionNav"), "AdminLearnMorePages builds dynamic section map");
      assert.ok(imagePanelsSrc.includes("LearnMoreImageEditorDrawer"), "LearnMoreAllImagesPanel opens Click-to-Edit Drawer");
      assert.ok(imagePanelsSrc.includes("image-overview-search"), "Overview includes search input");
      assert.ok(imagePanelsSrc.includes("source-filter-overrides"), "Overview includes Custom Overrides filter");
      assert.ok(imagePanelsSrc.includes("source-filter-builtin"), "Overview includes Built-In Media filter");
      assert.ok(workspacePartsSrc.includes("AdminImagePresentationControls"), "Drawer reuses existing AdminImagePresentationControls");
      assert.ok(workspacePartsSrc.includes("restoreLearnMoreTargetOriginalImage"), "Drawer supports Restore Original Image");
    }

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
