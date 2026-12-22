import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function bundle(entry, outfile) {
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
    platform: "node",
  });
  return import(pathToFileURL(outfile).href);
}

function createSupabaseMock() {
  const state = {
    configs: {},
    productRows: {},
    productUpdates: [],
    upserts: [],
    failNextUpsertKey: null,
    failNextProductUpdate: false,
    failNextReadKey: null,
  };

  const client = {
    from(table) {
      return {
        select() {
          return {
            eq(_column, key) {
              return {
                async maybeSingle() {
                  if (state.failNextReadKey === key) {
                    state.failNextReadKey = null;
                    return { data: null, error: new Error("Mocked gallery read failure") };
                  }
                  const config = state.configs[key];
                  return { data: config === undefined ? null : { config }, error: null };
                },
              };
            },
          };
        },
        async upsert(row) {
          state.upserts.push({ table, row: structuredClone(row) });
          if (state.failNextUpsertKey === row.key) {
            state.failNextUpsertKey = null;
            return { error: new Error("Mocked gallery write failure") };
          }
          state.configs[row.key] = structuredClone(row.config);
          return { error: null };
        },
        update(values) {
          return {
            async eq(_column, slug) {
              state.productUpdates.push({ slug, values: structuredClone(values) });
              if (state.failNextProductUpdate) {
                state.failNextProductUpdate = false;
                return { error: new Error("Mocked product image synchronization failure") };
              }
              state.productRows[slug] = {
                ...(state.productRows[slug] || {}),
                ...structuredClone(values),
              };
              return { error: null };
            },
          };
        },
      };
    },
  };

  return { client, state };
}

function makeProduct(slug, id = `product-${slug}`) {
  const images = [0, 1, 2, 3].map((index) => ({
    id: `${slug}-image-${index}`,
    src: `https://catalogue.test/${slug}-${index}.webp`,
    alt: `${slug} view ${index + 1}`,
    imagePresentation: index === 1 ? { objectFit: "contain", aspectRatio: "4/3" } : undefined,
  }));
  return {
    id,
    slug,
    name: slug,
    brand: "Apple",
    category: "Phones",
    subcategory: "Phones",
    mainWebsiteSection: "iPhone",
    model: slug,
    generation: "",
    images,
    thumbnail: images[2].src,
    primaryImageIndex: 2,
    variants: [],
    price: 100,
    stockQuantity: 4,
    stockStatus: "In Stock",
    condition: slug.startsWith("uk-used-") ? "UK Used" : "Brand New",
    storage: [],
    colors: [],
    description: "Fixture description",
    specifications: [],
    includedItems: [],
    available: true,
    archived: false,
    tags: [],
  };
}

function makeGallery(slug, items = [], extra = {}) {
  return {
    slug,
    productId: `product-${slug}`,
    productName: slug,
    updatedAt: "2026-12-01T00:00:00.000Z",
    isPublished: false,
    hasDraft: true,
    items,
    ...extra,
  };
}

function makeItem(id, position, { isMain = false, colorFinish, imagePresentation } = {}) {
  return {
    id,
    src: `https://catalogue.test/${id}.webp`,
    alt: `${id} image`,
    position,
    isMain,
    colorFinish,
    imagePresentation,
  };
}

function makeConditionProduct(slug = "shared-iphone-model") {
  const product = makeProduct(slug, `product-${slug}`);
  product.condition = "To Confirm";
  product.variants = [
    {
      id: `${product.id}-brand-new`, productId: product.id, title: `${slug} Brand New`,
      condition: "Brand New", price: 1200, stockQuantity: 2, stockStatus: "In Stock",
      available: true, storage: "128GB", finish: "Black",
    },
    {
      id: `${product.id}-used`, productId: product.id, title: `${slug} UK Used`,
      condition: "Very Good", price: 800, stockQuantity: 1, stockStatus: "In Stock",
      available: true, storage: "128GB", finish: "Black",
    },
  ];
  return product;
}

function createMemoryStorage() {
  const values = new Map();
  return {
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
}

export async function testBuyGalleryPublishing(root = projectRoot, outdir, productEditor, repository) {
  const ownedOutdir = !outdir;
  const testOutdir = outdir || await mkdtemp(path.join(tmpdir(), "buy-gallery-publish-test-"));
  await writeFile(
    path.join(testOutdir, "buy-gallery-supabase-mock.mjs"),
    "export const supabase = globalThis.__buyGalleryTestSupabase ?? null;\nexport const isSupabaseConfigured = () => Boolean(supabase);\n"
  );
  await writeFile(
    path.join(testOutdir, "variant-metadata-supabase-mock.mjs"),
    "export const supabase = globalThis.__variantMetadataTestSupabase ?? null;\nexport const productImagesBucket = 'product-images';\nexport const isSupabaseConfigured = () => Boolean(supabase);\nexport const getSupabaseOrThrow = () => { if (!supabase) throw new Error('Mock Supabase client missing'); return supabase; };\n"
  );
  await writeFile(
    path.join(testOutdir, "variant-metadata-admin-mock.mjs"),
    "export const assertAdminAal2 = async () => 'admin';\nexport const isLocalAdminActive = () => false;\n"
  );

  if (!productEditor) {
    productEditor = await bundle(path.join(root, "src/pages/admin/AdminProductManager.tsx"), path.join(testOutdir, "gallery-product-editor.mjs"));
  }
  if (!repository) {
    repository = await bundle(path.join(root, "src/catalog/supabaseProductRepository.ts"), path.join(testOutdir, "gallery-product-repository.mjs"));
  }
  const laneHelpers = await bundle(path.join(root, "src/catalog/variantConditionLane.ts"), path.join(testOutdir, "variant-condition-lane.mjs"));
  const shopClassification = await bundle(path.join(root, "src/catalog/shopClassification.ts"), path.join(testOutdir, "shop-classification.mjs"));
  const colorGalleryUtils = await bundle(path.join(root, "src/utils/productColorGallery.ts"), path.join(testOutdir, "product-color-gallery.mjs"));
  const productImageUtils = await bundle(path.join(root, "src/utils/productImages.ts"), path.join(testOutdir, "product-images.mjs"));
  const hardwareMetadata = await bundle(path.join(root, "src/catalog/variantHardwareMetadata.ts"), path.join(testOutdir, "variant-hardware-metadata.mjs"));

  await build({
    bundle: true,
    entryPoints: [path.join(root, "src/catalog/supabaseProductRepository.ts")],
    plugins: [{
      name: "variant-metadata-write-mocks",
      setup(esbuild) {
        esbuild.onResolve({ filter: /^\.\.\/lib\/supabase$/ }, () => ({ path: path.join(testOutdir, "variant-metadata-supabase-mock.mjs") }));
        esbuild.onResolve({ filter: /^\.\.\/admin\/adminAuthorization$/ }, () => ({ path: path.join(testOutdir, "variant-metadata-admin-mock.mjs") }));
      },
    }],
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
    outfile: path.join(testOutdir, "variant-metadata-write-repository.mjs"),
    platform: "node",
  });

  await build({
    bundle: true,
    entryPoints: [path.join(root, "src/cms/buyGalleryRepository.ts")],
    plugins: [{
      name: "buy-gallery-supabase-mock",
      setup(esbuild) {
        esbuild.onResolve({ filter: /^\.\.\/lib\/supabase$/ }, () => ({
          path: path.join(testOutdir, "buy-gallery-supabase-mock.mjs"),
        }));
      },
    }],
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
    outfile: path.join(testOutdir, "buy-gallery-repository-test.mjs"),
    platform: "node",
  });

  const { client, state } = createSupabaseMock();
  const memoryStorage = createMemoryStorage();
  const originalWindow = globalThis.window;
  const originalStorage = globalThis.localStorage;
  const originalBroadcastChannel = globalThis.BroadcastChannel;
  globalThis.window = {
    location: { search: "" },
    dispatchEvent() {},
  };
  globalThis.localStorage = memoryStorage;
  globalThis.BroadcastChannel = undefined;
  globalThis.__buyGalleryTestSupabase = client;

  try {
    const galleryRepository = await import(pathToFileURL(path.join(testOutdir, "buy-gallery-repository-test.mjs")).href);
    const hardwareVariant = {
      id: "hardware-exact-variant",
      productId: "hardware-product",
      title: "iPhone verified hardware SKU",
      condition: "Brand New",
      appleModelIdentifier: "Axxxx",
      regionOfSale: "GB",
      simConfiguration: "other-verified",
      simConfigurationDescription: "Verified nano-SIM configuration for the recorded regional SKU",
      price: 1000,
      stockStatus: "In Stock",
      stockQuantity: 3,
      available: true,
      position: 1,
    };
    const storedHardwareVariant = repository.variantToRow(hardwareVariant);
    assert.equal(storedHardwareVariant.id, hardwareVariant.id, "Apple hardware metadata remains attached to its exact variant ID");
    assert.equal(storedHardwareVariant.apple_model_identifier, hardwareVariant.appleModelIdentifier, "Admin model identifier maps to its database column");
    assert.equal(storedHardwareVariant.region_of_sale, hardwareVariant.regionOfSale, "Admin region maps to its database column");
    assert.equal(storedHardwareVariant.sim_configuration, "other-verified", "Alternative SIM configuration is stored as a recognized value");
    assert.equal(storedHardwareVariant.sim_configuration_description, hardwareVariant.simConfigurationDescription, "Alternative SIM explanation is stored separately");
    const reloadedHardwareVariant = repository.rowToVariant(storedHardwareVariant);
    assert.deepEqual(
      [reloadedHardwareVariant.appleModelIdentifier, reloadedHardwareVariant.regionOfSale, reloadedHardwareVariant.simConfiguration, reloadedHardwareVariant.simConfigurationDescription],
      [hardwareVariant.appleModelIdentifier, hardwareVariant.regionOfSale, hardwareVariant.simConfiguration, hardwareVariant.simConfigurationDescription],
      "Admin-saved hardware metadata reloads without changing values"
    );

    const siblingVariant = { ...hardwareVariant, id: "hardware-sibling-variant", appleModelIdentifier: "Ayyyy", regionOfSale: "US", simConfiguration: "esim-only", simConfigurationDescription: undefined };
    const siblingBefore = repository.variantToRow(siblingVariant);
    const editedHardwareVariant = repository.variantToRow({ ...hardwareVariant, regionOfSale: "US" });
    const persistedHardwareRows = [storedHardwareVariant, siblingBefore].map((row) => row.id === editedHardwareVariant.id ? editedHardwareVariant : row);
    assert.equal(persistedHardwareRows[0].region_of_sale, "US", "Editing a variant changes the selected variant's metadata");
    assert.deepEqual(persistedHardwareRows[1], siblingBefore, "Editing one variant leaves every sibling variant unchanged");
    const writeCalls = [];
    const simulatedVariantTable = new Map([[storedHardwareVariant.id, storedHardwareVariant], [siblingBefore.id, siblingBefore]]);
    globalThis.__variantMetadataTestSupabase = {
      from(table) {
        return {
          upsert(rows, options) {
            writeCalls.push({ table, rows: structuredClone(rows), options });
            for (const row of rows) simulatedVariantTable.set(row.id, { ...simulatedVariantTable.get(row.id), ...structuredClone(row) });
            return { select: async () => ({ data: rows, error: null }) };
          },
        };
      },
    };
    const writeRepository = await import(pathToFileURL(path.join(testOutdir, "variant-metadata-write-repository.mjs")).href);
    await writeRepository.upsertProductVariants([{ ...hardwareVariant, regionOfSale: "US" }]);
    assert.deepEqual(writeCalls.map((call) => call.rows.map((row) => row.id)), [[hardwareVariant.id]], "Admin metadata save sends only the selected variant ID to Supabase");
    assert.deepEqual(simulatedVariantTable.get(siblingBefore.id), siblingBefore, "The repository upsert leaves sibling database rows unchanged");
    delete globalThis.__variantMetadataTestSupabase;
    assert.match(
      await readFile(path.join(root, "src/pages/admin/AdminProductManager.tsx"), "utf8"),
      /upsertProductVariants\(\[\s*\{\s*\.\.\.variant/,
      "Admin specification edits submit only the selected variant ID"
    );
    const hardwareConfiguratorSource = await readFile(path.join(root, "src/components/buy/AppleDeviceConfigurator.tsx"), "utf8");
    assert.match(hardwareConfiguratorSource, /formatSimConfiguration\(simConfiguration, matchingSimVariant\?\.simConfigurationDescription\)/, "The storefront displays the separately stored alternative hardware explanation");

    const nullMetadataVariant = repository.rowToVariant({
      ...storedHardwareVariant,
      apple_model_identifier: null,
      region_of_sale: null,
      sim_configuration: null,
      sim_configuration_description: null,
    });
    assert.deepEqual(
      [nullMetadataVariant.appleModelIdentifier, nullMetadataVariant.regionOfSale, nullMetadataVariant.simConfiguration, nullMetadataVariant.simConfigurationDescription],
      [undefined, undefined, undefined, undefined],
      "Legacy variants with NULL hardware metadata remain valid"
    );
    assert.equal(hardwareMetadata.validateVariantHardwareMetadata({ regionOfSale: "GBR" }) !== null, true, "Region codes longer than ISO alpha-2 are rejected");
    assert.equal(hardwareMetadata.validateVariantHardwareMetadata({ regionOfSale: "g1" }) !== null, true, "Malformed region codes are rejected");
    assert.equal(hardwareMetadata.validateVariantHardwareMetadata({ simConfiguration: "satellite-sim" }) !== null, true, "Unrecognized SIM values are rejected");
    assert.equal(hardwareMetadata.validateVariantHardwareMetadata({ simConfiguration: null, simConfigurationDescription: null }), null, "Non-SIM products may omit SIM metadata");
    assert.equal(hardwareMetadata.validateVariantHardwareMetadata({ simConfiguration: "esim-only" }), null, "Recognized SIM values do not require an alternative description");
    assert.equal(hardwareMetadata.validateVariantHardwareMetadata({ simConfiguration: "other-verified" }) !== null, true, "Alternative SIM configuration requires an explanation");
    assert.equal(hardwareMetadata.validateVariantHardwareMetadata({ simConfiguration: "other-verified", simConfigurationDescription: "   " }) !== null, true, "Whitespace-only alternative SIM descriptions are rejected");
    assert.equal(hardwareMetadata.validateVariantHardwareMetadata({ simConfiguration: "other-verified", simConfigurationDescription: "Verified regional hardware" }), null, "A described alternative SIM configuration is valid");
    assert.equal(hardwareMetadata.validateVariantHardwareMetadata({ simConfiguration: "esim-only", simConfigurationDescription: "Not an alternative" }) !== null, true, "Other SIM values must not carry an alternative description");
    assert.equal(hardwareMetadata.validateVariantHardwareMetadata({ simConfiguration: null, simConfigurationDescription: "Orphaned explanation" }) !== null, true, "A NULL SIM configuration cannot carry a description");
    assert.equal(hardwareMetadata.normalizeVariantSimMetadata("verified:legacy verified SIM").simConfiguration, "other-verified", "The old Admin encoding reads as the new recognized alternative value");

    const candidateSql = await readFile(path.join(root, "supabase/local-testing/variant_hardware_metadata_phase4_5_candidate.sql"), "utf8");
    assert.match(candidateSql, /ADD COLUMN apple_model_identifier text/i, "Local candidate adds the Apple model identifier");
    assert.match(candidateSql, /ADD COLUMN region_of_sale text/i, "Local candidate adds the sale region");
    assert.match(candidateSql, /ADD COLUMN sim_configuration text/i, "Local candidate adds a recognized SIM value");
    assert.match(candidateSql, /ADD COLUMN sim_configuration_description text/i, "Local candidate adds a separate alternative explanation");
    assert.match(candidateSql, /region_of_sale IS NULL OR region_of_sale ~ '\^\[A-Z\]\{2\}\$'/, "Local candidate validates ISO alpha-2 region-code shape");
    assert.match(candidateSql, /'other-verified'/, "Local candidate recognizes only the reviewed alternative SIM enum");
    assert.match(
      candidateSql,
      /product_variants_sim_configuration_description_check\s+CHECK\s*\(\s*CASE\s+WHEN sim_configuration = 'other-verified'[\s\S]*?THEN NULLIF\([\s\S]*?\) IS NOT NULL\s+ELSE sim_configuration_description IS NULL\s+END\s*\)/,
      "The candidate uses a CASE constraint with explicit NULL-safe alternative and non-alternative rules"
    );

    const reset = (published = {}) => {
      state.configs = { buy_galleries: published };
      state.productRows = {};
      state.productUpdates = [];
      state.upserts = [];
      state.failNextUpsertKey = null;
      state.failNextProductUpdate = false;
      state.failNextReadKey = null;
      memoryStorage.clear();
    };

    // Condition lanes use recorded variant conditions. Legacy/unclassified
    // images stay in Brand New and are hidden from UK Used without changing data.
    const sharedProduct = makeConditionProduct();
    const originalSharedProduct = structuredClone(sharedProduct);
    const usedView = laneHelpers.buildConditionLaneProduct(sharedProduct, "uk-used");
    const brandNewView = laneHelpers.buildConditionLaneProduct(sharedProduct, "brand-new");
    assert.ok(usedView, "A UK Used lane remains a product listing without assigned images");
    assert.equal(usedView.condition, "Very Good", "The UK Used condition badge comes from its recorded variant");
    assert.equal(usedView.price, 800, "The UK Used starting price comes from its eligible variant");
    assert.equal(usedView.available, true, "A UK Used product remains selectable when its gallery is empty");
    assert.deepEqual(usedView.images, [], "Unclassified legacy images are not assigned to the UK Used lane");
    assert.deepEqual(brandNewView.variants.map((variant) => variant.id), [`${sharedProduct.id}-brand-new`], "Brand New listings exclude all used variants");
    assert.deepEqual(usedView.variants.map((variant) => variant.id), [`${sharedProduct.id}-used`], "UK Used listings exclude all Brand New variants");
    assert.deepEqual(sharedProduct, originalSharedProduct, "Creating lane views does not mutate the parent record or its image assignments");
    const legacyOverrideConfig = {
      ukUsedOverrides: {
        [sharedProduct.id]: {
          productIdOrSlug: sharedProduct.id,
          visible: true,
          customImages: [{ src: "https://catalogue.test/old-used-override.webp", alt: "Legacy override" }],
        },
      },
    };
    assert.deepEqual(
      shopClassification.resolveShopProductGallery(usedView, legacyOverrideConfig),
      [],
      "Unclassified legacy CMS override images are hidden from UK Used storefront cards"
    );
    legacyOverrideConfig.ukUsedOverrides[sharedProduct.id].customImages = [
      { id: "classified-used-cms", src: "https://catalogue.test/new-used-override.webp", alt: "Assigned used image", conditionLane: "uk-used", variantIds: [`${sharedProduct.id}-used`] },
      { id: "cross-lane-cms", src: "https://catalogue.test/cross-lane-override.webp", alt: "Cross-lane image", conditionLane: "uk-used", variantIds: [`${sharedProduct.id}-brand-new`] },
    ];
    assert.deepEqual(
      shopClassification.resolveShopProductGallery(usedView, legacyOverrideConfig).map((image) => image.id),
      ["classified-used-cms"],
      "Only classified CMS overrides linked to UK Used variants appear in the UK Used storefront"
    );
    assert.deepEqual(
      galleryRepository.buildDefaultBuyGallery(laneHelpers.buildProductImageLaneView(sharedProduct, "uk-used"), undefined, "uk-used").items,
      [],
      "A default UK Used gallery does not inherit unclassified or Brand New product images"
    );
    const ambiguousImageResolution = colorGalleryUtils.resolveColorGallery({
      product: sharedProduct,
      slug: sharedProduct.slug,
      fallbackImages: sharedProduct.images.map((image) => ({ src: image.src, alt: image.alt })),
    });
    assert.deepEqual(ambiguousImageResolution.images, [], "A direct detail route without a lane cannot expose shared legacy images for a mixed-condition parent");
    assert.deepEqual(productImageUtils.resolveProductGallery(sharedProduct), [], "Generic product-image fallback also fails closed for an unselected mixed-condition parent");

    const legacyUsedParent = makeConditionProduct("legacy-uk-used-direct-page");
    legacyUsedParent.condition = "UK Used";
    legacyUsedParent.variants = [legacyUsedParent.variants[1]];
    assert.deepEqual(productImageUtils.resolveProductGallery(legacyUsedParent), [], "Direct UK Used product pages hide unclassified legacy product images");

    const taggedProduct = makeConditionProduct("tagged-shared-model");
    const [brandNewVariant, usedVariant] = taggedProduct.variants;
    taggedProduct.images = [
      { id: "brand-new-assignment", src: "https://catalogue.test/brand-new.webp", alt: "Brand New", conditionLane: "brand-new", variantIds: [brandNewVariant.id] },
      { id: "uk-used-assignment", src: "https://supabase.test/storage/v1/object/public/product-images/uk-used/used.webp", alt: "UK Used", conditionLane: "uk-used", variantIds: [usedVariant.id] },
      { id: "cross-lane-assignment", src: "https://supabase.test/storage/v1/object/public/product-images/uk-used/mixed.webp", alt: "Mixed lane", conditionLane: "uk-used", variantIds: [brandNewVariant.id, usedVariant.id] },
      { id: "unclassified-legacy", src: "https://catalogue.test/legacy.webp", alt: "Legacy" },
    ];
    assert.deepEqual(laneHelpers.getProductImagesForConditionLane(taggedProduct, "brand-new").map((image) => image.id), ["brand-new-assignment", "unclassified-legacy"], "Brand New keeps its explicit and legacy image assignments");
    assert.deepEqual(laneHelpers.getProductImagesForConditionLane(taggedProduct, "uk-used").map((image) => image.id), ["uk-used-assignment"], "UK Used exposes only explicitly tagged images whose complete assignment stays within UK Used variants");
    const taggedUsedView = laneHelpers.buildConditionLaneProduct(taggedProduct, "uk-used");
    assert.deepEqual(productImageUtils.resolveProductGallery(taggedUsedView).map((image) => image.id), ["uk-used-assignment"], "An explicitly selected UK Used lane keeps only its tagged product image");
    const taggedUsedColorGallery = colorGalleryUtils.resolveColorGallery({ product: taggedUsedView, selectedColor: "Black" });
    assert.ok(taggedUsedColorGallery.images.every((image) => image.src === "https://supabase.test/storage/v1/object/public/product-images/uk-used/used.webp"), "UK Used colour-gallery resolution uses only the matching UK Used assignment");

    reset();
    const wrongUsedAssignment = makeGallery(taggedProduct.slug, [
      { ...makeItem("wrong-lane-used", 0), conditionLane: "uk-used", variantIds: [brandNewVariant.id] },
    ], { conditionLane: "uk-used" });
    await assert.rejects(
      galleryRepository.saveDraftBuyGallery(taggedProduct.slug, wrongUsedAssignment, { ...taggedProduct, conditionLane: "uk-used" }),
      /Every image assignment must target variants in the selected condition lane/,
      "A UK Used image cannot be assigned to a Brand New variant"
    );
    const wrongBrandNewAssignment = makeGallery(taggedProduct.slug, [
      { ...makeItem("wrong-lane-new", 0), conditionLane: "brand-new", variantIds: [usedVariant.id] },
    ], { conditionLane: "brand-new" });
    await assert.rejects(
      galleryRepository.saveDraftBuyGallery(taggedProduct.slug, wrongBrandNewAssignment, { ...taggedProduct, conditionLane: "brand-new" }),
      /Every image assignment must target variants in the selected condition lane/,
      "A Brand New image cannot be assigned to a UK Used variant"
    );

    // 1. Reproduce the reported failure before the fix: empty universal items
    // currently synchronize an empty array over four existing product images.
    reset();
    const fourImageProduct = makeProduct("iphone-16");
    const originalImages = structuredClone(fourImageProduct.images);
    let emptyPublishCallbackProduct;
    await galleryRepository.publishBuyGallery(
      fourImageProduct.slug,
      makeGallery(fourImageProduct.slug),
      fourImageProduct,
      (updated) => { emptyPublishCallbackProduct = updated; }
    );
    assert.equal(emptyPublishCallbackProduct, undefined, "Empty universal gallery publishing leaves the product callback untouched");
    assert.deepEqual(fourImageProduct.images, originalImages, "Empty universal gallery publishing preserves all four existing product images and their metadata");
    assert.equal(fourImageProduct.primaryImageIndex, 2, "Empty universal gallery publishing preserves the existing primary image index");
    assert.equal(fourImageProduct.thumbnail, originalImages[2].src, "Empty universal gallery publishing preserves the existing thumbnail");
    assert.equal(state.productUpdates.length, 0, "Empty universal gallery publishing does not update the product row");

    // 2. Finish-only publish keeps product images untouched and preserves both
    // dedicated map shapes, their item IDs, order, and selected primary image.
    reset();
    const finishProduct = makeProduct("iphone-16-pro");
    const existingFinishImages = structuredClone(finishProduct.images);
    const blackId = "iphone-16-pro::Black";
    const blackFirst = makeItem("black-front", 0, { isMain: true, colorFinish: "Black" });
    const blackSecond = makeItem("black-back", 1, { colorFinish: "Black" });
    let finishCallbackProduct;
    const finishPublished = await galleryRepository.publishBuyGallery(
      finishProduct.slug,
      makeGallery(finishProduct.slug, [], {
        finishItems: { Black: [blackSecond, blackFirst] },
        colorVariantGalleries: { [blackId]: [blackSecond, blackFirst] },
      }),
      finishProduct,
      (updated) => { finishCallbackProduct = updated; }
    );
    assert.equal(finishCallbackProduct, undefined, "Finish-only publishing leaves the product image callback untouched");
    assert.equal(state.productUpdates.length, 0, "Finish-only publishing does not update the product row");
    assert.deepEqual(finishProduct.images, existingFinishImages, "Finish-only publishing leaves all existing product image references intact");
    assert.deepEqual(finishPublished.finishItems.Black.map((item) => item.id), ["black-front", "black-back"], "Finish item ordering and IDs are normalized and retained");
    assert.equal(finishPublished.finishItems.Black[0].isMain, true, "Finish primary selection is retained");
    assert.deepEqual(finishPublished.colorVariantGalleries[blackId].map((item) => item.id), ["black-front", "black-back"], "Colour-variant mapping is preserved");

    // 3. A non-empty universal gallery synchronizes its intended order while
    // retaining supported product-image identifiers and presentation metadata.
    reset();
    const orderedProduct = makeProduct("macbook-air-13-m5");
    const orderedItems = [
      makeItem("new-front", 0, { isMain: true }),
      makeItem("new-side", 1, { imagePresentation: { objectFit: "contain", aspectRatio: "4/3" } }),
      makeItem("new-back", 2),
    ];
    await galleryRepository.saveDraftBuyGallery(orderedProduct.slug, makeGallery(orderedProduct.slug, orderedItems));
    let orderedCallbackProduct;
    const orderedPublished = await galleryRepository.publishBuyGallery(
      orderedProduct.slug,
      makeGallery(orderedProduct.slug, orderedItems),
      orderedProduct,
      (updated) => { orderedCallbackProduct = updated; }
    );
    assert.deepEqual(orderedCallbackProduct.images.map((image) => image.id), ["new-front", "new-side", "new-back"], "Universal gallery image IDs and ordering synchronize to the product");
    assert.deepEqual(orderedCallbackProduct.images[1].imagePresentation, orderedItems[1].imagePresentation, "Supported image presentation metadata survives product synchronization");
    assert.equal(state.productUpdates.at(-1).values.primary_image, 0, "The first universal gallery image is persisted as primary");
    assert.deepEqual(orderedPublished.items.map((item) => item.id), ["new-front", "new-side", "new-back"], "Published universal gallery retains the requested order");
    assert.equal(memoryStorage.getItem("buy_galleries_drafts_v1"), "{}", "A successful publish clears the local draft after product synchronization");
    assert.deepEqual(state.configs.buy_galleries_drafts, {}, "A successful publish clears the remote draft after product synchronization");

    // 4. Selecting the second submitted image as primary promotes that exact
    // image to index zero and persists the corresponding database index.
    reset();
    const primaryProduct = makeProduct("ipad-air-11-inch-m4");
    const primaryItems = [
      makeItem("angle-a", 0),
      makeItem("selected-primary", 1, { isMain: true }),
      makeItem("angle-c", 2),
    ];
    let primaryCallbackProduct;
    await galleryRepository.publishBuyGallery(
      primaryProduct.slug,
      makeGallery(primaryProduct.slug, primaryItems),
      primaryProduct,
      (updated) => { primaryCallbackProduct = updated; }
    );
    assert.equal(primaryCallbackProduct.images[0].id, "selected-primary", "The selected second image becomes the persisted primary image");
    assert.equal(primaryCallbackProduct.primaryImageIndex, 0, "Primary image index follows the gallery's primary-first normalization");
    assert.equal(state.productUpdates.at(-1).values.primary_image, 0, "The primary-first index is persisted to the products row");

    // 5. The separate Admin Product Manager image-removal/save path can still
    // intentionally persist an empty product image array.
    const explicitClearProduct = makeProduct("explicit-image-clear");
    const clearForm = productEditor.productToForm(explicitClearProduct);
    const clearedProduct = productEditor.formToProduct(
      { ...clearForm, images: [], primaryImageIndex: 0 },
      [explicitClearProduct]
    );
    const clearedRow = repository.productToRow(clearedProduct);
    assert.deepEqual(clearedRow.images, [], "Explicit Product Manager image removal can still serialize an empty image array");
    assert.deepEqual(repository.rowToProduct(clearedRow).images, [], "An explicit clear survives the product repository round trip");
    const adminProductSource = await readFile(path.join(root, "src/pages/admin/AdminProductManager.tsx"), "utf8");
    assert.match(adminProductSource, /const removeImage = \(imageId: string\) =>[\s\S]*?setForm\(\{ \.\.\.form, images, primaryImageIndex \}\)/, "Admin Product Manager retains its explicit image-removal form action");

    // 6. Failures before the published-gallery write and during product sync
    // leave product images and the saved draft available for retry.
    reset();
    const failedProduct = makeProduct("failed-publish-product");
    const draft = makeGallery(failedProduct.slug, [makeItem("draft-photo", 0, { isMain: true })]);
    await galleryRepository.saveDraftBuyGallery(failedProduct.slug, draft);
    const savedDraftText = memoryStorage.getItem("buy_galleries_drafts_v1");
    state.failNextUpsertKey = "buy_galleries";
    await assert.rejects(
      galleryRepository.publishBuyGallery(failedProduct.slug, draft, failedProduct),
      /Failed to save published gallery to database/,
      "A failed published-gallery write is reported"
    );
    assert.equal(state.productUpdates.length, 0, "A failed gallery write cannot reach product image synchronization");
    assert.deepEqual(failedProduct.images, makeProduct(failedProduct.slug).images, "A failed gallery write leaves the existing product image array unchanged");
    assert.equal(memoryStorage.getItem("buy_galleries_drafts_v1"), savedDraftText, "A failed gallery write preserves the saved local draft for retry");
    assert.ok(state.configs.buy_galleries_drafts[failedProduct.slug], "A failed gallery write preserves the saved remote draft");

    reset();
    const failedSyncProduct = makeProduct("failed-product-sync");
    const syncDraft = makeGallery(failedSyncProduct.slug, [makeItem("sync-draft-photo", 0, { isMain: true })]);
    await galleryRepository.saveDraftBuyGallery(failedSyncProduct.slug, syncDraft);
    const savedSyncDraftText = memoryStorage.getItem("buy_galleries_drafts_v1");
    const originalSyncImages = structuredClone(failedSyncProduct.images);
    let failedSyncCallbackProduct;
    state.failNextProductUpdate = true;
    await assert.rejects(
      galleryRepository.publishBuyGallery(
        failedSyncProduct.slug,
        syncDraft,
        failedSyncProduct,
        (updated) => { failedSyncCallbackProduct = updated; }
      ),
      /product card images could not be synchronized/,
      "A product-image synchronization failure is reported"
    );
    assert.equal(failedSyncCallbackProduct, undefined, "A failed product sync cannot publish an unsaved product update to the caller");
    assert.deepEqual(failedSyncProduct.images, originalSyncImages, "A failed product sync does not mutate the existing product image array");
    assert.equal(state.productRows[failedSyncProduct.slug], undefined, "A failed product sync does not record product image changes");
    assert.equal(memoryStorage.getItem("buy_galleries_drafts_v1"), savedSyncDraftText, "A failed product sync keeps the saved local draft for retry");
    assert.ok(state.configs.buy_galleries_drafts[failedSyncProduct.slug], "A failed product sync keeps the saved remote draft for retry");

    reset();
    const failedCleanupSlug = "draft-cleanup-read-failure";
    const cleanupDraft = makeGallery(failedCleanupSlug, [makeItem("cleanup-draft-photo", 0, { isMain: true })]);
    await galleryRepository.saveDraftBuyGallery(failedCleanupSlug, cleanupDraft);
    const savedCleanupDraftText = memoryStorage.getItem("buy_galleries_drafts_v1");
    state.failNextReadKey = "buy_galleries_drafts";
    const originalWarn = console.warn;
    console.warn = () => {};
    try {
      await galleryRepository.publishBuyGallery(failedCleanupSlug, cleanupDraft);
    } finally {
      console.warn = originalWarn;
    }
    assert.equal(memoryStorage.getItem("buy_galleries_drafts_v1"), savedCleanupDraftText, "A failed remote draft read cannot clear the local saved draft");
    assert.ok(state.configs.buy_galleries_drafts[failedCleanupSlug], "A failed remote draft read cannot erase remote draft records");
    assert.equal(state.upserts.filter(({ row }) => row.key === "buy_galleries_drafts").length, 1, "Failed draft reads do not upsert an empty replacement map");

    // 7. Publishing either condition lane updates only its exact gallery and
    // product slug; the counterpart's gallery data remains byte-for-byte intact.
    const brandNewSlug = "iphone-16";
    const usedSlug = "uk-used-iphone-16";
    const brandNewExisting = makeGallery(brandNewSlug, [makeItem("brand-new-old", 0, { isMain: true })]);
    const usedExisting = makeGallery(usedSlug, [makeItem("used-old", 0, { isMain: true })]);
    reset({ [brandNewSlug]: brandNewExisting, [usedSlug]: usedExisting });
    const brandNewProduct = makeProduct(brandNewSlug);
    const usedProduct = makeProduct(usedSlug);
    await galleryRepository.publishBuyGallery(
      brandNewSlug,
      makeGallery(brandNewSlug, [makeItem("brand-new-new", 0, { isMain: true })]),
      brandNewProduct
    );
    assert.deepEqual(state.configs.buy_galleries[usedSlug], usedExisting, "Brand New gallery publishing leaves its UK Used counterpart unchanged");
    assert.deepEqual(state.productUpdates.map((update) => update.slug), [brandNewSlug], "Brand New publishing updates only the Brand New product row");
    await galleryRepository.publishBuyGallery(
      usedSlug,
      makeGallery(usedSlug, [makeItem("used-new", 0, { isMain: true })]),
      usedProduct
    );
    assert.deepEqual(state.configs.buy_galleries[brandNewSlug].items.map((item) => item.id), ["brand-new-new"], "UK Used gallery publishing leaves the updated Brand New gallery unchanged");
    assert.deepEqual(state.productUpdates.map((update) => update.slug), [brandNewSlug, usedSlug], "UK Used publishing updates only its own product row");

    // 8. Publishing an empty UK Used lane clears only confidently classified
    // UK Used assignments. Brand New and legacy/ambiguous image references,
    // the Brand New gallery, and the existing primary image remain intact.
    reset();
    const sameSlugProduct = makeConditionProduct("same-model-two-lanes");
    const [sameSlugBrandNewVariant, sameSlugUsedVariant] = sameSlugProduct.variants;
    sameSlugProduct.images = [
      { id: "approved-brand-new", src: "https://catalogue.test/approved-brand-new.webp", alt: "Approved Brand New", conditionLane: "brand-new", variantIds: [sameSlugBrandNewVariant.id] },
      { id: "old-uk-used", src: "https://catalogue.test/old-uk-used.webp", alt: "Old UK Used", conditionLane: "uk-used", variantIds: [sameSlugUsedVariant.id] },
      { id: "ambiguous-legacy", src: "https://catalogue.test/ambiguous.webp", alt: "Unclassified legacy" },
    ];
    sameSlugProduct.primaryImageIndex = 0;
    sameSlugProduct.thumbnail = sameSlugProduct.images[0].src;
    const approvedBrandNewGallery = makeGallery(sameSlugProduct.slug, [makeItem("approved-brand-new-gallery", 0, { isMain: true })], { conditionLane: "brand-new" });
    const oldUsedGallery = makeGallery(sameSlugProduct.slug, [makeItem("old-used-gallery", 0, { isMain: true })], { conditionLane: "uk-used" });
    reset({
      [`${sameSlugProduct.slug}::condition::brand-new`]: approvedBrandNewGallery,
      [`${sameSlugProduct.slug}::condition::uk-used`]: oldUsedGallery,
    });
    const productBeforeClear = structuredClone(sameSlugProduct);
    const clearedUsedGallery = await galleryRepository.publishBuyGallery(
      sameSlugProduct.slug,
      makeGallery(sameSlugProduct.slug, [], { conditionLane: "uk-used" }),
      { ...sameSlugProduct, conditionLane: "uk-used" }
    );
    assert.equal(clearedUsedGallery.items.length, 0, "Publishing an empty UK Used gallery removes old customer-facing UK Used gallery assignments");
    assert.deepEqual(state.configs.buy_galleries[`${sameSlugProduct.slug}::condition::brand-new`], approvedBrandNewGallery, "An empty UK Used publish leaves the Brand New gallery record unchanged");
    assert.deepEqual(state.productUpdates[0].values.images.map((image) => image.id), ["approved-brand-new", "ambiguous-legacy"], "Only explicitly classified UK Used product image assignments are removed");
    assert.equal(state.productUpdates[0].values.primary_image, 0, "UK Used cleanup preserves the Brand New primary image index");
    assert.deepEqual(sameSlugProduct.images, productBeforeClear.images, "Publishing returns a new record and does not mutate the source product object");

    // 9. A finish-only UK Used gallery updates its separate gallery but does
    // not overwrite product-level Brand New or legacy image assignments.
    reset();
    const finishOnlyProduct = makeConditionProduct("finish-only-used-model");
    const finishUsedVariant = finishOnlyProduct.variants[1];
    finishOnlyProduct.images = [{ id: "keep-brand-image", src: "https://catalogue.test/keep.webp", alt: "Brand New", conditionLane: "brand-new", variantIds: [finishOnlyProduct.variants[0].id] }];
    const usedFinishPhoto = { ...makeItem("used-black-finish", 0, { isMain: true, colorFinish: "Black" }), conditionLane: "uk-used", variantIds: [finishUsedVariant.id] };
    await galleryRepository.publishBuyGallery(
      finishOnlyProduct.slug,
      makeGallery(finishOnlyProduct.slug, [], { conditionLane: "uk-used", finishItems: { Black: [usedFinishPhoto] } }),
      { ...finishOnlyProduct, conditionLane: "uk-used" }
    );
    assert.equal(state.productUpdates.length, 0, "Finish-only publishing cannot sync an empty universal gallery over product images");

    // 10. Apple model starters use exact names, block existing records, and
    // start without guessed price/configuration or public availability.
    const appleModelModule = await bundle(path.join(root, "src/catalog/appleModelTemplates.ts"), path.join(testOutdir, "apple-model-templates.mjs"));
    const appleModel = (name) => appleModelModule.APPLE_MODEL_TEMPLATES.find((template) => template.name === name);
    const baselineLikeProducts = [
      { id: "iphone-17", slug: "iphone-17", name: "iPhone 17", model: "iPhone 17" },
      { id: "iphone-17-pro", slug: "iphone-17-pro", name: "iPhone 17 Pro", model: "iPhone 17 Pro" },
      { id: "airpods-max-2", slug: "airpods-max-2", name: "AirPods Max 2", model: "AirPods Max 2" },
    ];
    assert.equal(appleModelModule.findExistingAppleModel(appleModel("iPhone 17"), baselineLikeProducts).id, "iphone-17", "Existing base iPhone model blocks a duplicate template");
    assert.equal(appleModelModule.findExistingAppleModel(appleModel("iPhone 17 Pro"), baselineLikeProducts).id, "iphone-17-pro", "Exact model matching distinguishes Pro from base model");
    assert.equal(appleModelModule.findExistingAppleModel(appleModel("iPhone 18 Pro"), baselineLikeProducts), undefined, "A model absent from the baseline is available as a draft starter");
    assert.ok(appleModel("iPhone Duo") && appleModel("MacBook Neo") && appleModel("iPad mini (A20 Pro)"), "The model starter list includes current families without creating catalogue records");
    const modelAdminSource = await readFile(path.join(root, "src/pages/admin/AdminProductManager.tsx"), "utf8");
    assert.match(modelAdminSource, /data-testid="admin-apple-model-template-picker"/, "Admin exposes the duplicate-safe Apple model starter picker");
    assert.match(modelAdminSource, /available: false,/, "New Apple model shells start unavailable");
    assert.match(modelAdminSource, /newVariantAppleModelIdentifier[\s\S]*newVariantRegionOfSale[\s\S]*newVariantSimConfiguration/, "New variants can record model, region and SIM hardware fields");
    assert.match(modelAdminSource, /available: quantity > 0 && price > 0/, "New variants require a positive verified price and stock to be available");
    assert.match(modelAdminSource, /nextAvailable = available && nextPrice > 0 && nextQuantity > 0/, "Existing variants cannot remain available without a positive price and stock");
    assert.match(modelAdminSource, /validateVariantHardwareMetadata\(/, "New and edited variants use shared region and SIM configuration validation");
    assert.match(modelAdminSource, /upsertProductVariants\(\[\s*\{\s*\.\.\.variant/, "Specification edits upsert only the selected variant ID");
    assert.match(modelAdminSource, /updateVariantPriceAndStock\(variant\.id, fields\)/, "Price and stock updates target only the selected variant ID");
    assert.match(modelAdminSource, /storage: storage\.trim\(\) \|\| undefined/, "Existing variant storage edits persist with that variant only");

    // 11. UK Used cleanup is a draft assignment change and refuses Brand New.
    const usedClearFixture = makeGallery("used-clear-fixture", [makeItem("used-clear-main", 0, { isMain: true })], {
      conditionLane: "uk-used",
      isPublished: true,
      finishItems: { Black: [makeItem("used-clear-finish", 0, { isMain: true, colorFinish: "Black" })] },
      colorVariantGalleries: { black: [makeItem("used-clear-colour", 0, { isMain: true })] },
    });
    const beforeUsedClear = structuredClone(usedClearFixture);
    const stagedUsedClear = galleryRepository.clearUkUsedGalleryAssignmentsForDraft(usedClearFixture);
    assert.deepEqual(stagedUsedClear.items, [], "Staged UK Used cleanup clears universal gallery assignments");
    assert.equal(stagedUsedClear.finishItems, undefined, "Staged UK Used cleanup clears finish assignment maps");
    assert.equal(stagedUsedClear.colorVariantGalleries, undefined, "Staged UK Used cleanup clears variant gallery assignment maps");
    assert.equal(stagedUsedClear.hasDraft, true, "UK Used assignment cleanup requires a later explicit save or publish");
    assert.equal(stagedUsedClear.isPublished, true, "Existing published state remains until the draft is published");
    assert.deepEqual(usedClearFixture, beforeUsedClear, "Staging cleanup does not mutate the source gallery");
    assert.throws(() => galleryRepository.clearUkUsedGalleryAssignmentsForDraft(makeGallery("brand-clear-fixture", [], { conditionLane: "brand-new" })), /Only a UK Used gallery/, "Brand New assignment clearing is rejected");
    const adminBuySource = await readFile(path.join(root, "src/components/admin/AdminBuyPageGallery.tsx"), "utf8");
    assert.match(adminBuySource, /data-testid="review-clear-uk-used-image-assignments"/, "UK Used cleanup has an explicit review entry point");
    assert.match(adminBuySource, /data-testid="clear-uk-used-assignments-preview"/, "UK Used cleanup displays a preview and confirmation step");
    assert.match(adminBuySource, /Storage files remain untouched/, "UK Used cleanup warns that source Storage objects are preserved");
    assert.match(adminBuySource, /clearUkUsedGalleryAssignmentsForDraft/, "Admin stages assignment cleanup without deleting assets");

    assert.match(adminBuySource, /data-testid="admin-gallery-condition-lane"/, "Admin gallery exposes explicit Brand New and UK Used lane selection");
    assert.match(adminBuySource, /data-testid="admin-gallery-condition-lane"/, "Admin gallery exposes explicit Brand New and UK Used lane selection");
    assert.match(adminBuySource, /data-testid="admin-gallery-target-variant"/, "Admin gallery exposes exact lane-variant targeting");
    assert.match(adminBuySource, /uploadUkUsedProductImage/, "UK Used uploads use the dedicated existing UK Used storage path");
    assert.match(adminBuySource, /lanePersistenceProduct/, "Gallery publish receives the complete parent image array for safe partial synchronization");
    const productManagerSource = await readFile(path.join(root, "src/pages/admin/AdminProductManager.tsx"), "utf8");
    assert.match(productManagerSource, /data-testid="product-image-condition-lane"/, "Product Manager requires an explicit image condition lane");
    assert.match(productManagerSource, /data-testid="product-image-variant-assignment"/, "Product Manager targets recorded variants");
    assert.doesNotMatch(productManagerSource, /Used devices require genuine photographs of the actual unit uploaded before they can be published/, "UK Used publication is not blocked by an empty gallery");
    const configuratorSource = await readFile(path.join(root, "src/components/buy/AppleDeviceConfigurator.tsx"), "utf8");
    assert.match(configuratorSource, /isImageAssignedToConditionLane\(image, activeProduct, "uk-used"\)/, "Configurator rejects unclassified and cross-lane CMS overrides");
    const shopEditorSource = await readFile(path.join(root, "src/components/admin/AdminShopExperienceEditor.tsx"), "utf8");
    const createDeviceHandler = shopEditorSource.slice(
      shopEditorSource.indexOf("const handleCreateUkUsedDevice = async () => {"),
      shopEditorSource.indexOf("const handleCmsAction = async")
    );
    assert.doesNotMatch(createDeviceHandler, /uploadUkUsedProductImage/, "A new UK Used listing cannot upload an image before a recorded variant exists");
    assert.match(shopEditorSource, /Create the listing first, then add a recorded UK Used variant/, "Admin explains the variant-first assignment requirement");
    assert.match(shopEditorSource, /image\.conditionLane === "uk-used" && Boolean\(image\.variantIds\?\.length\)/, "Admin legacy image review requires explicit UK Used and variant assignment metadata");

    console.log("Buy gallery publishing and variant metadata regression tests passed (12 scenarios).");
  } finally {
    delete globalThis.__buyGalleryTestSupabase;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
    if (originalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = originalStorage;
    if (originalBroadcastChannel === undefined) delete globalThis.BroadcastChannel;
    else globalThis.BroadcastChannel = originalBroadcastChannel;
    if (ownedOutdir) await rm(testOutdir, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const testOutdir = await mkdtemp(path.join(tmpdir(), "buy-gallery-publish-test-"));
  try {
    await testBuyGalleryPublishing(projectRoot, testOutdir);
  } finally {
    await rm(testOutdir, { recursive: true, force: true });
  }
}
