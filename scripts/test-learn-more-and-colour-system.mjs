import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import path from "node:path";

const HOMEPAGE_NINE_SLUGS = [
  "iphone",
  "macbook-neo",
  "apple-watch-series-12",
  "iphone-duo",
  "apple-home-view",
  "gifts-they-will-love",
  "ipad-air",
  "macbook-air",
  "airpods-pro-3",
];

const SECONDARY_LEARN_MORE_SLUGS = [
  "iphone-18-pro",
  "iphone-air",
  "iphone-17",
  "iphone-16",
  "iphone-16e",
  "macbook-pro",
  "mac-mini",
  "ipad-pro",
  "ipad-a16",
  "ipad-mini-a17-pro",
  "apple-watch-ultra-4",
  "apple-watch-se-3",
  "airpods-5",
  "airpods-max-2",
];

const ALL_EDITORIAL_LEARN_MORE_SLUGS = [
  ...HOMEPAGE_NINE_SLUGS,
  ...SECONDARY_LEARN_MORE_SLUGS,
];

async function assertPublicAssetExists(projectRoot, src, label) {
  if (!src || !/^\/(products|videos)\//.test(src)) return;
  const fullPath = path.join(projectRoot, "public", src);
  try {
    await access(fullPath);
  } catch {
    assert.fail(`Missing public asset on disk for ${label}: ${src}`);
  }
}

function collectPublicMediaPaths(value, paths = []) {
  if (typeof value === "string" && /^\/(products|videos)\/.+\.(?:jpe?g|png|webp|svg|mp4|webm|mov)(?:[?#].*)?$/i.test(value)) {
    paths.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectPublicMediaPaths(item, paths);
  } else if (value && typeof value === "object") {
    for (const item of Object.values(value)) collectPublicMediaPaths(item, paths);
  }
  return paths;
}

export async function testLearnMoreAndColourSystem(projectRoot, bundle, outdir) {
  const editorialStoriesMod = await bundle(
    path.join(projectRoot, "src/catalog/editorialStories.ts"),
    path.join(outdir, "editorialStories-lm.mjs")
  );
  const learnMoreModulesMod = await bundle(
    path.join(projectRoot, "src/catalog/learnMoreModules.ts"),
    path.join(outdir, "learnMoreModules.mjs")
  );
  const learnMoreRepoMod = await bundle(
    path.join(projectRoot, "src/cms/learnMoreRepository.ts"),
    path.join(outdir, "learnMoreRepo-lm.mjs"),
    "browser"
  );
  const colorGalleryMod = await bundle(
    path.join(projectRoot, "src/utils/productColorGallery.ts"),
    path.join(outdir, "productColorGallery-lm.mjs")
  );
  const cartOpsMod = await bundle(
    path.join(projectRoot, "src/context/cartOperations.ts"),
    path.join(outdir, "cartOperations-lm.mjs")
  );
  const orderTypesMod = await bundle(
    path.join(projectRoot, "src/types/order.ts"),
    path.join(outdir, "orderTypes-lm.mjs")
  );
  const whatsappMod = await bundle(
    path.join(projectRoot, "src/utils/whatsapp.ts"),
    path.join(outdir, "whatsapp-lm.mjs")
  );
  const structuredDataMod = await bundle(
    path.join(projectRoot, "src/utils/structuredData.ts"),
    path.join(outdir, "structuredData.mjs")
  );
  const homepageBuilderUtilsMod = await bundle(
    path.join(projectRoot, "src/cms/homepageBuilderUtils.ts"),
    path.join(outdir, "homepageBuilderUtils-lm.mjs"),
    "browser"
  );
  const imagePresMod = await bundle(
    path.join(projectRoot, "src/cms/imagePresentation.ts"),
    path.join(outdir, "imagePresentation-lm.mjs"),
    "browser"
  );
  const learnMoreMediaMod = await bundle(
    path.join(projectRoot, "src/cms/learnMoreMedia.ts"),
    path.join(outdir, "learnMoreMedia-lm.mjs"),
    "browser"
  );
  const macStudioMod = await bundle(
    path.join(projectRoot, "src/data/macStudioStory.ts"),
    path.join(outdir, "macStudioStory-lm.mjs"),
    "browser"
  );
  const productExpMod = await bundle(
    path.join(projectRoot, "src/catalog/productExperience.ts"),
    path.join(outdir, "productExperience-lm.mjs"),
    "browser"
  );

  // =========================================================================
  // 1. All 23 Editorial Learn More Destinations (9 Homepage + 14 Secondary)
  // =========================================================================
  for (const slug of ALL_EDITORIAL_LEARN_MORE_SLUGS) {
    const story = editorialStoriesMod.editorialStories[slug];
    assert.ok(story, `Learn More story "${slug}" must exist`);
    assert.ok(story.hero?.src, `"${slug}" must define hero image`);
    assert.ok(story.finalImage?.src, `"${slug}" must define finalImage`);
    assert.equal(
      learnMoreRepoMod.isUnwantedAiAsset(story.hero.src),
      false,
      `"${slug}" hero must not reference blacklisted AI asset`
    );
    await assertPublicAssetExists(projectRoot, story.hero.src, `${slug} hero`);
    await assertPublicAssetExists(projectRoot, story.finalImage.src, `${slug} finalImage`);

    for (const hl of story.highlights || []) {
      assert.equal(
        learnMoreRepoMod.isUnwantedAiAsset(hl.image?.src),
        false,
        `"${slug}" highlight "${hl.label}" must not use blacklisted AI asset`
      );
      await assertPublicAssetExists(projectRoot, hl.image?.src, `${slug} highlight ${hl.label}`);
    }
    for (const ch of story.chapters || []) {
      assert.equal(
        learnMoreRepoMod.isUnwantedAiAsset(ch.image?.src),
        false,
        `"${slug}" chapter "${ch.id}" must not use blacklisted AI asset`
      );
      await assertPublicAssetExists(projectRoot, ch.image?.src, `${slug} chapter ${ch.id}`);
    }

    const interactive = learnMoreModulesMod.getLearnMoreInteractiveExperience(slug);
    const allBundledMedia = new Set([
      ...collectPublicMediaPaths(story),
      ...collectPublicMediaPaths(interactive),
    ]);
    for (const src of allBundledMedia) {
      await assertPublicAssetExists(projectRoot, src, slug + " media");
    }
    assert.ok(interactive, `"${slug}" must have bespoke interactive Learn More modules`);
    const moduleCount =
      (interactive.finishShowcase ? 1 : 0) +
      (interactive.featureTabs ? 1 : 0) +
      (interactive.comparison ? 1 : 0) +
      (interactive.curatedShowcase ? 1 : 0);
    assert.ok(
      moduleCount >= 2,
      `"${slug}" must expose at least 2 interactive modules (found ${moduleCount})`
    );

    if (interactive.finishShowcase) {
      assert.ok(
        interactive.finishShowcase.finishes.length >= 1,
        `"${slug}" Finish Studio needs at least 1 finish`
      );
      for (const fin of interactive.finishShowcase.finishes) {
        await assertPublicAssetExists(projectRoot, fin.image, `${slug} finish ${fin.name}`);
        for (const g of fin.gallery || []) {
          await assertPublicAssetExists(projectRoot, g.src, `${slug} finish ${fin.name} angle ${g.label}`);
        }
        for (const [sz, szImg] of Object.entries(fin.sizeImages || {})) {
          await assertPublicAssetExists(projectRoot, szImg.src, `${slug} finish ${fin.name} size ${sz}`);
        }
      }
    }
    if (interactive.featureTabs) {
      assert.ok(interactive.featureTabs.tabs.length >= 3, `"${slug}" Feature Tabs need 3+ tabs`);
      for (const tab of interactive.featureTabs.tabs) {
        await assertPublicAssetExists(projectRoot, tab.image?.src, `${slug} tab ${tab.id}`);
      }
    }
    if (interactive.comparison) {
      assert.ok(interactive.comparison.columns.length >= 2, `"${slug}" Comparison needs 2+ models`);
      for (const col of interactive.comparison.columns) {
        assert.doesNotMatch(col.fallbackPriceText || "", /GH₵\s*[\d,]+/, `"${slug}" uses live catalogue pricing instead of a hard-coded fallback amount`);
      }
      for (const col of interactive.comparison.columns) {
        await assertPublicAssetExists(projectRoot, col.image, `${slug} compare ${col.slug}`);
      }
    }
  }

  // Verify normalizeLearnMoreContent cleanses blacklisted AI assets in highlights/chapters & strips " (Copy)"
  const dirtyLearnMore = {
    kind: "editorial",
    story: {
      ...structuredClone(editorialStoriesMod.editorialStories["macbook-air"]),
      highlights: [
        {
          label: "Legacy",
          title: "Old AI",
          image: { src: "/products/campaigns/macbook-air-cinematic.webp", alt: "Old" },
          tone: "light",
        },
      ],
      chapters: [
        {
          id: "dirty-ch",
          label: "Legacy",
          title: "Old AI Chapter",
          image: { src: "/products/campaigns/macbook-air-cinematic.webp", alt: "Old" },
          tone: "light",
          layout: "split",
        },
      ],
    },
    sections: [
      {
        id: "sec-copy",
        type: "text-image",
        enabled: true,
        eyebrow: "Test",
        title: "iPhone 18 Pro (Copy)",
        body: "Body",
      },
    ],
  };
  const cleanedLearnMore = learnMoreRepoMod.normalizeLearnMoreContent(dirtyLearnMore, "macbook-air");
  assert.equal(
    learnMoreRepoMod.isUnwantedAiAsset(cleanedLearnMore.story.highlights[0].image.src),
    false,
    "normalizeLearnMoreContent cleanses blacklisted AI assets from highlights"
  );
  assert.equal(
    learnMoreRepoMod.isUnwantedAiAsset(cleanedLearnMore.story.chapters[0].image.src),
    false,
    "normalizeLearnMoreContent cleanses blacklisted AI assets from chapters"
  );
  assert.equal(
    cleanedLearnMore.sections[0].title,
    "iPhone 18 Pro",
    "normalizeLearnMoreContent removes accidental trailing ' (Copy)' from CMS section titles"
  );

  // Architectural wiring checks for Learn More & Admin
  const storyRendererSrc = await readFile(
    path.join(projectRoot, "src/components/MinimalEditorialProductStory.tsx"),
    "utf8"
  );
  assert.ok(storyRendererSrc.includes("LearnMoreFinishStudio"), "Story renderer mounts Finish Studio");
  assert.ok(storyRendererSrc.includes("LearnMoreFeatureTabs"), "Story renderer mounts Feature Tabs");
  assert.ok(storyRendererSrc.includes("LearnMoreComparisonMatrix"), "Story renderer mounts Comparison Matrix");
  assert.ok(storyRendererSrc.includes("LearnMoreCuratedShelf"), "Story renderer mounts Curated Shelf");
  assert.ok(storyRendererSrc.includes('sectionsAt(showcases, "after-hero")'), "Story renderer honours after-hero section placement");
  assert.ok(storyRendererSrc.includes('loading = "eager"'), "Editorial images default to eager loading so carousels never stall blank");
  assert.match(storyRendererSrc, /autoPlay=\{story\.hero\?\.autoplay !== false && !prefersReducedMotion\}/, "Learn More hero video autoplay respects reduced-motion preference");
  assert.match(storyRendererSrc, /matchMedia\("\(prefers-reduced-motion: reduce\)"\)/, "Learn More hero video reacts when reduced-motion preference changes");
  const editorialStyles = await readFile(path.join(projectRoot, "src/styles/minimal-editorial-story.css"), "utf8");
  assert.match(editorialStyles, /\.minimal-editorial-subnav\s*\{[^}]*top:\s*var\(--global-header-height,\s*44px\)/s, "Learn More local navigation remains visible below the global sticky header");
  assert.match(editorialStyles, /\.minimal-editorial-subnav-buy\s*\{[^}]*min-height:\s*44px/s, "Learn More sticky buy target meets the 44px touch target");
  assert.match(editorialStyles, /--learn-more-subnav-height:\s*52px/);
  assert.match(editorialStyles, /scroll-margin-top:\s*calc\(var\(--global-header-height,\s*44px\)\s*\+\s*var\(--learn-more-subnav-height\)/, "Learn More section links clear both sticky navigation bars");
  const mobileSubnavStyles = editorialStyles.slice(editorialStyles.indexOf("@media (max-width: 768px)"));
  assert.match(mobileSubnavStyles, /\.minimal-editorial-subnav-links\s*\{[^}]*overflow-x:\s*auto/s, "Mobile Learn More section links remain horizontally scrollable");
  assert.match(mobileSubnavStyles, /\.minimal-editorial-subnav-link\s*\{[^}]*min-height:\s*44px/s, "Mobile Learn More section links keep usable touch targets");
  assert.doesNotMatch(editorialStyles, /\.minimal-editorial-subnav-link\s*\{[^}]*display:\s*none/s, "Learn More section links are not hidden on small screens");
  assert.match(storyRendererSrc, /key === "information" && showInformation\)/, "Details navigation remains available when the page also has a curated shelf");
  assert.doesNotMatch(storyRendererSrc, /showInformation && !showCuratedShelf/, "Curated shopping does not suppress the Details navigation link");
  assert.equal(learnMoreModulesMod.getLearnMoreInteractiveExperience("mac-mini")?.comparison, undefined, "Mac mini does not inherit an unrelated MacBook size comparison");

  const macLaunchSrc = await readFile(path.join(projectRoot, "src/pages/MacLaunchPage.tsx"), "utf8");
  assert.equal(
    macLaunchSrc.includes("defaultEditorialShowcases"),
    false,
    "MacLaunchPage does not duplicate defaultEditorialShowcases for mac-mini"
  );

  // =========================================================================
  // 1b. iPhone Learn More Registration, Route Distinction & Mac Neo Guard
  // =========================================================================
  const iphoneContent = {
    kind: "editorial",
    story: structuredClone(editorialStoriesMod.editorialStories["iphone"]),
    sections: [],
  };
  assert.equal(
    learnMoreRepoMod.getLearnMoreFamily(iphoneContent),
    "iphone",
    "iPhone Learn More page must classify under iphone family in Admin"
  );
  assert.equal(
    learnMoreRepoMod.getLearnMorePublicPath(iphoneContent),
    "/learn-more/iphone",
    "iPhone Learn More public route must stay /learn-more/iphone (distinct from /iphone)"
  );
  assert.equal(
    homepageBuilderUtilsMod.deriveCampaignLearnMorePath({
      id: "iphone-hero",
      title: "iPhone",
      eyebrow: "Flagship",
      subtitle: "Lineup",
      primary: { label: "Shop", to: "/store" },
      secondary: { label: "Learn more", to: "/learn-more/iphone" },
      learnMoreSlug: "iphone",
    }),
    "/learn-more/iphone",
    "deriveCampaignLearnMorePath must route slug=iphone to /learn-more/iphone"
  );

  const contaminatedIphone = {
    kind: "editorial",
    story: structuredClone(editorialStoriesMod.editorialStories["iphone"]),
    sections: [
      {
        id: "mac-neo-leak",
        type: "text-image",
        enabled: true,
        eyebrow: "MEET MAC NEO",
        title: "MacBook Neo 13-inch",
        body: "Accidental Mac content",
      },
      {
        id: "iphone-legit",
        type: "text-image",
        enabled: true,
        eyebrow: "iPhone Lineup",
        title: "Pro Fusion Camera System",
        body: "Genuine iPhone editorial section",
      },
    ],
  };
  const guardedIphone = learnMoreRepoMod.normalizeLearnMoreContent(contaminatedIphone, "iphone");
  assert.equal(
    guardedIphone.sections.length,
    1,
    "iPhone Learn More sanitizer strips accidental Mac Neo / MEET MAC NEO sections"
  );
  assert.equal(guardedIphone.sections[0].id, "iphone-legit");

  // =========================================================================
  // 1c. Staged Cutout Media Promotion & Interactive CMS Wiring
  // =========================================================================
  const sanitizedCutoutPres = imagePresMod.sanitizeImagePresentationForStorage({
    backdropBlend: "cutout",
    originalImageUrl: "local-media://staged-orig-123",
    processedImageUrl: "local-media://staged-cutout-123",
  });
  assert.equal(
    sanitizedCutoutPres?.processedImageUrl,
    "local-media://staged-cutout-123",
    "sanitizeImagePresentationForStorage preserves staged local-media:// cutouts during Learn More drafting"
  );
  assert.equal(
    sanitizedCutoutPres?.originalImageUrl,
    "local-media://staged-orig-123",
    "sanitizeImagePresentationForStorage preserves staged local-media:// originals for Restore Original"
  );

  const stagedInteractivePage = {
    kind: "editorial",
    story: {
      ...structuredClone(editorialStoriesMod.editorialStories["iphone"]),
      hero: {
        ...structuredClone(editorialStoriesMod.editorialStories["iphone"].hero),
        imagePresentation: {
          backdropBlend: "cutout",
          originalImageUrl: "local-media://hero-orig",
          processedImageUrl: "local-media://hero-cutout",
        },
      },
      interactive: {
        finishShowcase: {
          eyebrow: "FINISHES",
          title: "Finishes",
          finishes: [
            {
              name: "Deep Burgundy",
              swatchHex: "#5a1f2c",
              image: "local-media://finish-1",
              alt: "Deep Burgundy",
              imagePresentation: {
                backdropBlend: "cutout",
                processedImageUrl: "local-media://finish-1-cutout",
              },
              gallery: [
                {
                  label: "Studio",
                  src: "local-media://finish-1-gal-0",
                  alt: "Studio",
                },
              ],
            },
          ],
        },
      },
    },
    sections: [],
  };
  const refs = learnMoreRepoMod.collectLearnMoreMediaReferences(stagedInteractivePage);
  const refUris = refs.localRefs.map((r) => r.uri);
  assert.ok(refUris.includes("local-media://hero-cutout"), "collectLearnMoreMediaReferences tracks hero cutout");
  assert.ok(refUris.includes("local-media://finish-1"), "collectLearnMoreMediaReferences tracks finish primary photo");
  assert.ok(refUris.includes("local-media://finish-1-cutout"), "collectLearnMoreMediaReferences tracks finish cutout");
  assert.ok(refUris.includes("local-media://finish-1-gal-0"), "collectLearnMoreMediaReferences tracks colour gallery angle");

  const promotedPage = learnMoreRepoMod.replaceLearnMoreMediaReferences(
    stagedInteractivePage,
    new Map([
      ["local-media://hero-cutout", "https://cdn.example.com/hero-cutout.png"],
      ["local-media://finish-1-cutout", "https://cdn.example.com/finish-1-cutout.png"],
      ["local-media://finish-1-gal-0", "https://cdn.example.com/finish-1-gal-0.png"],
    ])
  );
  assert.equal(promotedPage.story.hero.imagePresentation.processedImageUrl, "https://cdn.example.com/hero-cutout.png");
  assert.equal(
    promotedPage.story.interactive.finishShowcase.finishes[0].imagePresentation.processedImageUrl,
    "https://cdn.example.com/finish-1-cutout.png"
  );
  assert.equal(
    promotedPage.story.interactive.finishShowcase.finishes[0].gallery[0].src,
    "https://cdn.example.com/finish-1-gal-0.png"
  );

  const interactiveModulesSrc = await readFile(
    path.join(projectRoot, "src/components/LearnMoreInteractiveModules.tsx"),
    "utf8"
  );
  assert.ok(
    interactiveModulesSrc.includes("SwipeableProductGallery"),
    "LearnMoreFinishStudio reuses SwipeableProductGallery"
  );
  assert.ok(
    interactiveModulesSrc.includes("showThumbnails") && interactiveModulesSrc.includes("showDots"),
    "LearnMoreFinishStudio exposes thumbnails, counter, dots & editorial autoplay"
  );

  const adminLearnMoreSrc = await readFile(
    path.join(projectRoot, "src/pages/admin/AdminLearnMorePages.tsx"),
    "utf8"
  );
  assert.ok(
    adminLearnMoreSrc.includes("LearnMoreInteractiveInspector"),
    "AdminLearnMorePages mounts complete interactive Learn More inspectors"
  );
  assert.ok(
    adminLearnMoreSrc.includes("autoMatchUploadedImageInBrowser"),
    "AdminLearnMorePages applies Automatic Background Matching on image uploads"
  );

  // =========================================================================
  // 2. Device Colour Gallery Coverage & Query Pre-Selection
  // =========================================================================
  for (const color of ["Midnight", "Starlight", "Silver"]) {
    const res = colorGalleryMod.resolveColorGallery({
      slug: "apple-watch-se-2nd-generation",
      selectedColor: color,
    });
    assert.equal(res.hasDedicatedColorImages, true, `Apple Watch SE 2nd Gen ${color} has dedicated studio image`);
    await assertPublicAssetExists(projectRoot, res.mainImage?.src, `watch-se-2 ${color}`);
  }

  for (const color of ["Silver", "Space Gray", "Sky Blue", "Pink", "Green"]) {
    const res = colorGalleryMod.resolveColorGallery({
      slug: "airpods-max-lightning",
      selectedColor: color,
    });
    assert.equal(res.hasDedicatedColorImages, true, `AirPods Max Lightning ${color} has dedicated studio image`);
    await assertPublicAssetExists(projectRoot, res.mainImage?.src, `airpods-max-lightning ${color}`);
  }

  for (const color of ["Midnight", "Starlight", "Green", "Blue", "(PRODUCT)RED", "Silver", "Gold", "Graphite", "Titanium", "Space Black"]) {
    const res = colorGalleryMod.resolveColorGallery({
      slug: "apple-watch-series-7",
      selectedColor: color,
    });
    assert.equal(res.hasDedicatedColorImages, true, `Apple Watch Series 7 ${color} has dedicated finish image`);
    await assertPublicAssetExists(projectRoot, res.mainImage?.src, `watch-s7 ${color}`);
  }

  const buyPrimitivesSrc = await readFile(path.join(projectRoot, "src/components/buy/BuyPrimitives.tsx"), "utf8");
  assert.ok(buyPrimitivesSrc.includes('params.get("color")'), "useBuyEntrySelection reads ?color= query param");
  assert.ok(buyPrimitivesSrc.includes('params.get("size")'), "useBuyEntrySelection reads ?size= query param");
  assert.ok(buyPrimitivesSrc.includes("showThumbnails = false"), "BuyLayout uses dot-only pagination without thumbnail row");

  const configuratorSrc = await readFile(path.join(projectRoot, "src/components/buy/AppleDeviceConfigurator.tsx"), "utf8");
  assert.ok(configuratorSrc.includes("showThumbnails={false}"), "AppleDeviceConfigurator uses dot-only pagination without thumbnail row");
  assert.ok(configuratorSrc.includes("showDots={true}"), "AppleDeviceConfigurator renders accessible pagination dots");
  assert.ok(configuratorSrc.includes("buildProductVariantsJsonLd"), "AppleDeviceConfigurator emits ProductGroup JSON-LD");

  const pdpSrc = await readFile(path.join(projectRoot, "src/pages/ProductDetailsPage.tsx"), "utf8");
  assert.ok(pdpSrc.includes("showThumbnails={false}"), "ProductDetailsPage uses dot-only pagination without thumbnail row");
  assert.ok(pdpSrc.includes("showDots={true}"), "ProductDetailsPage renders accessible pagination dots");
  assert.ok(pdpSrc.includes("buildProductVariantsJsonLd"), "ProductDetailsPage emits ProductGroup JSON-LD");

  const buyCssSrc = await readFile(path.join(projectRoot, "src/styles/apple-buy-experience.css"), "utf8");
  assert.ok(
    buyCssSrc.includes(".apple-buy-dot.is-active .apple-buy-dot-inner") &&
      buyCssSrc.includes("background: var(--brand-gold, #d8a72d)"),
    "Active gallery pagination dot uses Buy & Sell GH gold brand colour"
  );

  const motionCssSrc = await readFile(path.join(projectRoot, "src/styles/apple-interactions.css"), "utf8");
  assert.ok(motionCssSrc.includes("--bsg-ease-luxury"), "Motion system defines luxury easing curve");
  assert.ok(motionCssSrc.includes("--bsg-ease-cinema"), "Motion system defines cinematic easing curve");
  assert.ok(motionCssSrc.includes("--bsg-duration-hero-zoom"), "Motion system defines slow cinematic hero dolly-out duration");
  assert.ok(motionCssSrc.includes("[data-bsg-parallax]"), "Motion system styles subtle GPU scroll parallax");
  assert.ok(motionCssSrc.includes("[data-bsg-cinematic-hero="), "Motion system styles slow-motion hero zoom");
  assert.ok(motionCssSrc.includes(".instant-search-panel"), "Motion system polishes InstantSearch modal transitions");
  assert.ok(motionCssSrc.includes("prefers-reduced-motion: reduce"), "Motion system honours prefers-reduced-motion");
  const motionCssWithoutBackdrop = motionCssSrc.replace(/(?:-webkit-)?backdrop-filter:\s*blur\([^)]*\)/gi, "");
  assert.equal(
    /\bfilter:\s*blur\(/i.test(motionCssWithoutBackdrop),
    false,
    "Product image transitions never apply CSS blur filters"
  );

  const siteMotionSrc = await readFile(path.join(projectRoot, "src/motion/useSiteMotion.ts"), "utf8");
  assert.ok(siteMotionSrc.includes("IntersectionObserver"), "Site motion uses IntersectionObserver for progressive scroll reveals");
  assert.ok(siteMotionSrc.includes("CINEMATIC_HERO_SELECTORS"), "Site motion orchestrates cinematic non-video hero photography");
  assert.ok(siteMotionSrc.includes("PARALLAX_MEDIA_SELECTORS"), "Site motion orchestrates subtle bounded GPU scroll parallax");
  assert.ok(
    siteMotionSrc.includes(".home-ref-hero[data-media-mode='video']") && siteMotionSrc.includes('el.tagName === "VIDEO"'),
    "Site motion strictly excludes cinematic video sections from reveal/zoom/parallax interference"
  );
  assert.ok(siteMotionSrc.includes("prefers-reduced-motion: reduce"), "Site motion hook respects prefers-reduced-motion");
  assert.ok(siteMotionSrc.includes("neutralizeAllMotion"), "Site motion clears parallax and reveals cleanly on reduced-motion change");
  const appSrc = await readFile(path.join(projectRoot, "src/App.tsx"), "utf8");
  assert.ok(appSrc.includes("useSiteMotion(mainRef"), "PublicShell activates centralized site motion system");
  assert.ok(appSrc.includes("bsg-route-transition"), "PublicShell applies restrained route fade transitions");

  const bagCssSrc = await readFile(path.join(projectRoot, "src/styles/bag-review.css"), "utf8");
  assert.ok(bagCssSrc.includes("bag-backdrop-in") && bagCssSrc.includes("prefers-reduced-motion: reduce"), "Bag drawer uses smooth backdrop + slide transitions with reduced-motion fallback");

  // Verify reduced-motion CSS block explicitly disables parallax, hero zoom, tab fade, and search modal animations
  const reducedBlockIdx = motionCssSrc.indexOf("@media (prefers-reduced-motion: reduce)");
  assert.ok(reducedBlockIdx > 0, "apple-interactions.css includes @media (prefers-reduced-motion: reduce) block");
  const reducedBlock = motionCssSrc.slice(reducedBlockIdx);
  for (const requiredToken of [
    ".bsg-route-transition",
    ".apple-buy-color-fade",
    ".bsg-tab-fade",
    "[data-bsg-cinematic-hero]",
    "[data-bsg-parallax]",
    "[data-bsg-reveal]",
    ".instant-search-panel",
    ".apple-buy-lightbox-dialog",
    "translate: none !important",
    "scale: none !important",
    "animation: none !important",
  ]) {
    assert.ok(
      reducedBlock.includes(requiredToken),
      `prefers-reduced-motion block neutralizes ${requiredToken}`
    );
  }

  const adminProdSrc = await readFile(path.join(projectRoot, "src/pages/admin/AdminProductManager.tsx"), "utf8");
  assert.ok(adminProdSrc.includes("deleteProductVariant"), "AdminProductManager supports deleting variants");
  assert.ok(adminProdSrc.includes("New variant chip"), "AdminProductManager supports chip/RAM/size/connectivity variant specs");
  assert.ok(adminProdSrc.includes("getPublishedBuyGallerySync"), "AdminProductManager surfaces Buy Gallery governance badge");
  assert.ok(adminProdSrc.includes("autoMatchUploadedImageInBrowser"), "AdminProductManager applies automatic background matching on product uploads");
  assert.ok(adminProdSrc.includes("uploadUkUsedProductImage"), "AdminProductManager stores new UK Used uploads in the condition-specific Storage path");
  assert.ok(adminProdSrc.includes("Upload UK Used Product Photos"), "Admin product upload control identifies the UK Used photo lane");
  assert.equal(
    [...adminProdSrc.matchAll(/imageAssignmentLane === "uk-used"\s*\?\s*await uploadUkUsedProductImage/g)].length,
    1,
    "Main product uploads select the UK Used uploader from the explicitly selected assignment lane"
  );
  assert.equal(
    [...adminProdSrc.matchAll(/itemLane === "uk-used"\s*\?\s*await uploadUkUsedProductImage/g)].length,
    1,
    "Processed-image replacements preserve the existing image assignment lane"
  );

  const adminBuyGallerySrc = await readFile(
    path.join(projectRoot, "src/components/admin/AdminBuyPageGallery.tsx"),
    "utf8"
  );
  assert.ok(
    adminBuyGallerySrc.includes("autoMatchUploadedImageInBrowser"),
    "AdminBuyPageGallery runs automatic background matching on upload/replace/media-select"
  );
  assert.ok(
    adminBuyGallerySrc.includes("handleRestorePreviousImage"),
    "AdminBuyPageGallery supports non-destructive Restore Previous Image"
  );
  assert.ok(
    adminBuyGallerySrc.includes('data-testid="buy-gallery-restore-prev"'),
    "AdminBuyPageGallery exposes Restore Previous Image action"
  );
  assert.ok(
    adminBuyGallerySrc.includes("showThumbnails={false}"),
    "AdminBuyPageGallery preview matches dot-only storefront buying gallery"
  );
  assert.ok(adminBuyGallerySrc.includes("uploadUkUsedProductImage"), "Buy gallery uploads respect the UK Used Storage path");
  assert.match(adminBuyGallerySrc, /const uploaded = isUkUsed\s*\?\s*await uploadUkUsedProductImage/, "Buy Gallery upload and replacement use the UK Used uploader when the listing is UK Used");

  const buyGalleryRepositorySrc = await readFile(path.join(projectRoot, "src/cms/buyGalleryRepository.ts"), "utf8");
  assert.ok(
    buyGalleryRepositorySrc.includes("error: productImageSyncError") && buyGalleryRepositorySrc.includes("The gallery was published, but the product card images could not be synchronized"),
    "Gallery publish reports product-image synchronization failures instead of silently succeeding"
  );

  const sitemapXml = await readFile(path.join(projectRoot, "public/sitemap.xml"), "utf8");
  for (const requiredUrl of [
    "https://buyandsellgh.com/learn-more/iphone",
    "https://buyandsellgh.com/mac/macbook-neo",
    "https://buyandsellgh.com/watch/apple-watch-series-12",
    "https://buyandsellgh.com/iphone/iphone-duo",
    "https://buyandsellgh.com/learn-more/apple-home-view",
    "https://buyandsellgh.com/learn-more/gifts-they-will-love",
    "https://buyandsellgh.com/ipad/ipad-air",
    "https://buyandsellgh.com/mac/macbook-air",
    "https://buyandsellgh.com/airpods/airpods-pro-3",
    "https://buyandsellgh.com/mac/macbook-pro",
    "https://buyandsellgh.com/ipad/ipad-pro",
    "https://buyandsellgh.com/watch/apple-watch-ultra-4",
    "https://buyandsellgh.com/airpods/airpods-max-2",
  ]) {
    assert.ok(sitemapXml.includes(requiredUrl), `sitemap.xml includes ${requiredUrl}`);
  }

  // =========================================================================
  // 3. Cart Option Key Isolation & Order Spec Persistence
  // =========================================================================
  const watchProd = {
    id: "watch-s12-id",
    name: "Apple Watch Series 12",
    slug: "apple-watch-series-12",
    category: "Apple Watches",
    brand: "Apple",
    model: "Apple Watch Series 12",
    price: 7800,
    storage: ["GPS"],
    condition: "Brand New",
    colors: ["Jet Black", "Silver"],
    stockStatus: "In Stock",
    stockQuantity: 10,
    imageTone: "light",
    description: "Series 12",
    specs: [],
    box: [],
    images: [],
  };

  // Backwards-compatible 4-tuple when no extra options exist
  const basicCart = cartOpsMod.addCartItem([], watchProd, "GPS", "Jet Black", 1);
  assert.equal(JSON.parse(cartOpsMod.cartItemKey(basicCart[0])).length, 4, "Standard cart item key keeps 4-tuple format");

  // Distinct watch bands MUST remain separate cart line items
  let multiCart = cartOpsMod.addCartItem([], watchProd, "GPS", "Jet Black", 1, undefined, undefined, {
    bandStyle: "Sport Band",
    bandColor: "Midnight",
    bandSize: "S/M",
  });
  multiCart = cartOpsMod.addCartItem(multiCart, watchProd, "GPS", "Jet Black", 1, undefined, undefined, {
    bandStyle: "Milanese Loop",
    bandColor: "Natural",
    bandSize: "M/L",
  });
  assert.equal(multiCart.length, 2, "Distinct watch bands on same model/colour remain separate cart items");

  const firstKey = cartOpsMod.cartItemKey(multiCart[0]);
  const secondKey = cartOpsMod.cartItemKey(multiCart[1]);
  assert.notEqual(firstKey, secondKey, "Distinct configured option signatures produce distinct cart keys");

  multiCart = cartOpsMod.updateCartQuantity(multiCart, watchProd.id, "GPS", "Jet Black", 2, undefined, secondKey);
  assert.equal(multiCart[0].quantity, 1, "Updating second option line by itemKey leaves first line untouched");
  assert.equal(multiCart[1].quantity, 2, "Updating second option line by itemKey updates exact target line");

  multiCart = cartOpsMod.removeCartItem(multiCart, watchProd.id, "GPS", "Jet Black", undefined, firstKey);
  assert.equal(multiCart.length, 1, "Removing by itemKey deletes only the targeted option line");
  assert.equal(multiCart[0].options.bandStyle, "Milanese Loop", "Remaining cart line retains Milanese Loop options");

  // Order configuration summary preserves rich options cleanly without DB migration
  const specBlock = orderTypesMod.formatOrderConfigurationSummary([
    {
      productId: watchProd.id,
      productSlug: watchProd.slug,
      productName: watchProd.name,
      selectedStorage: "GPS",
      selectedColour: "Jet Black",
      quantity: 1,
      specifications: {
        caseSize: "46mm",
        bandStyle: "Milanese Loop",
        bandColor: "Natural",
        tradeIn: "No",
      },
    },
  ]);
  assert.ok(specBlock.includes("[Configured Specs]"), "Configured specs block header emitted");
  assert.ok(specBlock.includes("Case Size: 46mm"), "Case size preserved in order notes");
  assert.ok(specBlock.includes("Band: Milanese Loop"), "Band style preserved in order notes");
  assert.equal(specBlock.includes("Trade-In: No"), false, "Default Trade-In: No is omitted from summary");

  const waUrl = decodeURIComponent(
    whatsappMod.orderRequestWhatsAppUrl({
      referenceNumber: "BSG-TEST-SPEC",
      customer: {
        fullName: "Kofi Boateng",
        phone: "0240000000",
        whatsapp: "0240000000",
        fulfilmentType: "pickup",
        preferredPaymentMethod: "Pay on Pickup",
      },
      items: [
        {
          productId: watchProd.id,
          productSlug: watchProd.slug,
          productName: watchProd.name,
          productImage: "",
          storage: "GPS",
          colour: "Jet Black",
          condition: "Brand New",
          quantity: 1,
          unitPrice: 7800,
          lineTotal: 7800,
        },
      ],
      subtotal: 7800,
      deliveryFee: null,
      total: 7800,
      paymentStatus: "Unpaid",
      status: "Pending",
      adminNote: "",
      createdAt: new Date().toISOString(),
    })
  );
  assert.ok(waUrl.includes("Preferred payment: Pay on Pickup"), "WhatsApp order summary includes customer payment method");

  // =========================================================================
  // 4. Google Product Variants Structured Data (ProductGroup + hasVariant)
  // =========================================================================
  const multiVariantProduct = {
    ...watchProd,
    slug: "iphone-18-pro",
    name: "iPhone 18 Pro",
    colors: ["Deep Burgundy", "Space Black", "Natural Titanium"],
    storage: ["256GB", "512GB"],
    variants: [
      {
        id: "v1",
        productId: "p1",
        title: "256GB",
        sku: "IP18P-256",
        storage: "256GB",
        condition: "Brand New",
        price: 18500,
        stockStatus: "In Stock",
        stockQuantity: 4,
        available: true,
        position: 1,
      },
      {
        id: "v2",
        productId: "p1",
        title: "512GB",
        sku: "IP18P-512",
        storage: "512GB",
        condition: "Brand New",
        price: 21500,
        stockStatus: "In Stock",
        stockQuantity: 2,
        available: true,
        position: 2,
      },
    ],
  };

  const groupSchema = structuredDataMod.buildProductVariantsJsonLd(multiVariantProduct, {
    canonicalPath: "/shop/buy-iphone/iphone-18-pro",
    resolveImageForColor: (col) => `/products/colors/iphone-18-pro/${String(col || "").toLowerCase().replace(/\s+/g, "-")}.jpg`,
  });
  assert.equal(groupSchema["@type"], "ProductGroup", "Multi-variant product emits ProductGroup schema");
  assert.equal(groupSchema.productGroupID, "iphone-18-pro");
  assert.deepEqual(groupSchema.variesBy, ["https://schema.org/color", "https://schema.org/size"]);
  assert.equal(groupSchema.hasVariant.length, 6, "3 colours × 2 storages emits 6 Product variants");
  assert.equal(groupSchema.hasVariant[0].offers.priceCurrency, "GHS");
  assert.equal(groupSchema.hasVariant[0].offers.price, 18500);
  assert.ok(groupSchema.hasVariant[0].offers.url.includes("color=Deep%20Burgundy"), "Variant offer URL links exact colour");

  const singleSchema = structuredDataMod.buildProductVariantsJsonLd(
    { ...watchProd, colors: ["White"], storage: ["Standard"], variants: [] },
    { canonicalPath: "/product/single-item" }
  );
  assert.equal(singleSchema["@type"], "Product", "Single-variant product emits Product schema");

  const orgSchema = structuredDataMod.buildStoreOrganizationJsonLd();
  assert.equal(orgSchema["@type"], "ElectronicsStore");
  assert.equal(orgSchema.address.addressCountry, "GH");

  // =========================================================================
  // 5. 25-Page Learn More Art Direction, Zero Missing Slots & CMS Protection
  // =========================================================================
  const EXPECTED_NEW_EDITORIAL_ASSETS = [
    // Wave 1 (9 approved bespoke photographs)
    "/products/learn-more-editorial/iphone/hero-lineup.jpg",
    "/products/learn-more-editorial/iphone/camera-macro.jpg",
    "/products/learn-more-editorial/iphone/lifestyle-accra-creator.jpg",
    "/products/learn-more-editorial/iphone/closing-collection.jpg",
    "/products/learn-more-editorial/macbook-neo/hero-studio.jpg",
    "/products/learn-more-editorial/macbook-neo/keyboard-touchid-macro.jpg",
    "/products/learn-more-editorial/macbook-neo/campus-accra-workspace.jpg",
    "/products/learn-more-editorial/macbook-neo/closing-lineup.jpg",
    "/products/learn-more-editorial/watch-s12/bands-flatlay.jpg",
    // Wave 2 (14 approved bespoke photographs covering all remaining Homepage Priority 9 pages)
    "/products/learn-more-editorial/watch-s12/crown-case-macro.jpg",
    "/products/learn-more-editorial/watch-s12/wrist-lifestyle.jpg",
    "/products/learn-more-editorial/watch-s12/closing-finishes.jpg",
    "/products/learn-more-editorial/iphone-duo/hinge-macro.jpg",
    "/products/learn-more-editorial/iphone-duo/multitasking-desk.jpg",
    "/products/learn-more-editorial/iphone-duo/folded-hand-lifestyle.jpg",
    "/products/learn-more-editorial/apple-home-view/kitchen-morning.jpg",
    "/products/learn-more-editorial/apple-home-view/base-hinge-macro.jpg",
    "/products/learn-more-editorial/gifts-they-will-love/audio-wearable-gift.jpg",
    "/products/learn-more-editorial/ipad-air/creative-pencil-studio.jpg",
    "/products/learn-more-editorial/ipad-air/keyboard-workspace.jpg",
    "/products/learn-more-editorial/macbook-air/thin-profile-macro.jpg",
    "/products/learn-more-editorial/macbook-air/portability-travel-lifestyle.jpg",
    "/products/learn-more-editorial/airpods-pro-3/eartip-acoustic-macro.jpg",
  ];
  const builtInMedia = new Set(learnMoreRepoMod.getBuiltInLearnMoreMedia());
  for (const assetUrl of EXPECTED_NEW_EDITORIAL_ASSETS) {
    await assertPublicAssetExists(projectRoot, assetUrl, `new editorial asset ${assetUrl}`);
    assert.ok(builtInMedia.has(assetUrl), `Admin Learn More Media Library exposes ${assetUrl}`);
  }
  assert.ok(
    interactiveModulesSrc.includes("showThumbnails={Boolean(showcase.showThumbnails)}"),
    "LearnMoreFinishStudio defaults to dot-only pagination matching Buy Configurators"
  );

  for (const slug of ALL_EDITORIAL_LEARN_MORE_SLUGS) {
    const story = editorialStoriesMod.editorialStories[slug];
    for (const ch of story.chapters || []) {
      assert.ok(ch.image?.src, `"${slug}" chapter "${ch.id}" must have a non-empty image.src`);
      assert.ok(
        !ch.image.src.includes("iphone-18-pro-camera-macro.jpg"),
        `"${slug}" must not use rejected AI-engraved macro`
      );
      if (slug === "macbook-pro") {
        assert.ok(!ch.image.src.includes("macbook-air"), `macbook-pro chapter "${ch.id}" must not show macbook-air media`);
      }
      if (slug === "ipad-pro") {
        assert.ok(!ch.image.src.includes("ipad-air"), `ipad-pro chapter "${ch.id}" must not show ipad-air media`);
      }
      await assertPublicAssetExists(projectRoot, ch.image.src, `${slug} chapter ${ch.id}`);
    }
    for (const hl of story.highlights || []) {
      assert.ok(hl.image?.src, `"${slug}" highlight "${hl.label}" must have a non-empty image.src`);
      if (slug === "macbook-pro") {
        assert.ok(!hl.image.src.includes("macbook-air"), `macbook-pro highlight "${hl.label}" must not show macbook-air media`);
      }
      if (slug === "ipad-pro") {
        assert.ok(!hl.image.src.includes("ipad-air"), `ipad-pro highlight "${hl.label}" must not show ipad-air media`);
      }
    }
  }

  // Mac Studio (Page #24): all 5 panels have imagery and are editable in Admin All Images
  assert.equal(macStudioMod.macStudioStory.panels.length, 5, "Mac Studio must have 5 panels");
  for (const panel of macStudioMod.macStudioStory.panels) {
    assert.ok(panel.image?.src, `Mac Studio panel "${panel.id}" must include an editorial image`);
    await assertPublicAssetExists(projectRoot, panel.image.src, `mac-studio panel ${panel.id}`);
  }
  const macStudioDoc = { kind: "mac-studio", story: structuredClone(macStudioMod.macStudioStory), sections: [] };
  const macStudioSlots = learnMoreMediaMod.extractAllLearnMoreImages(macStudioDoc);
  assert.ok(macStudioSlots.length >= 6, "Admin All Images exposes Mac Studio hero + all 5 panels");
  const updatedMacStudio = learnMoreMediaMod.replaceLearnMoreMedia(
    macStudioDoc,
    { field: "macStudioPanelImage", panelIndex: 1 },
    "https://example.supabase.co/storage/v1/object/public/learn-more-media/custom-panel.jpg"
  );
  assert.equal(
    updatedMacStudio.story.panels[1].image.src,
    "https://example.supabase.co/storage/v1/object/public/learn-more-media/custom-panel.jpg",
    "Admin replaceLearnMoreMedia updates Mac Studio panel images cleanly"
  );
  assert.equal(updatedMacStudio.story.panels[1].image.cmsAssetOverride, true);

  // Charging & Power (Page #25): every highlight, design, and gallery asset exists on disk
  const chargingStory = productExpMod.productStories.find((s) => s.slug === "charging-and-power");
  assert.ok(chargingStory, "charging-and-power story must exist");
  await assertPublicAssetExists(projectRoot, chargingStory.media?.src, "charging-and-power hero");
  await assertPublicAssetExists(projectRoot, chargingStory.designMedia?.src, "charging-and-power designMedia");
  for (const hl of chargingStory.highlights || []) {
    await assertPublicAssetExists(projectRoot, hl.media?.src, `charging-and-power highlight ${hl.label}`);
  }
  for (const g of chargingStory.galleryMedia || []) {
    await assertPublicAssetExists(projectRoot, g.src, "charging-and-power gallery item");
  }

  // Owner-uploaded Supabase media preservation vs untouched legacy bundled refresh
  const savedWithOwnerUpload = {
    hero: {
      src: "https://demo.supabase.co/storage/v1/object/public/learn-more-media/owner-hero.jpg",
      alt: "Owner hero",
      cmsAssetOverride: true,
    },
    finalImage: {
      src: "/products/iphone-redesign/lineup-iphone-18-pro.webp",
      alt: "Untouched legacy bundled default",
    },
  };
  const bundledUpgrade = {
    hero: {
      src: "/products/learn-more-editorial/iphone/hero-lineup.jpg",
      alt: "New bundled hero",
    },
    finalImage: {
      src: "/products/learn-more-editorial/iphone/closing-collection.jpg",
      alt: "New bundled closing",
    },
  };
  const mergedProtection = learnMoreRepoMod.refreshBundledStoryAssets(savedWithOwnerUpload, bundledUpgrade);
  assert.equal(
    mergedProtection.hero.src,
    "https://demo.supabase.co/storage/v1/object/public/learn-more-media/owner-hero.jpg",
    "refreshBundledStoryAssets preserves owner-uploaded Supabase media"
  );
  assert.equal(
    mergedProtection.finalImage.src,
    "/products/learn-more-editorial/iphone/closing-collection.jpg",
    "refreshBundledStoryAssets upgrades untouched legacy bundled static defaults"
  );

  console.log("Learn More, Colour System, Cart/Order Specs & Structured Data tests passed");
}
