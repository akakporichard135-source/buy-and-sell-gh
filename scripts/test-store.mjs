import assert from "node:assert/strict";

export function testStore({ presentation, product, productEditor, repository, catalogueDiscovery, productImages, shopSource, cardSource }) {
  assert.equal(presentation.STORE_BATCH_SIZE, 12, "Initial Store render stays secondary to the discovery experience");
  assert.deepEqual(presentation.storeFilterChoices(["256GB", "128GB", "256GB", "", undefined]), ["128GB", "256GB"], "Filter options derive from real inventory without duplicates");
  assert.ok(presentation.storeFilterChoices(["256GB"], "512GB").includes("512GB"), "Deep-linked selected values remain clear even when no products match");
  assert.deepEqual(presentation.storeCardFacts({ ...product, storage: ["128GB", "256GB", "512GB", "1TB"] }), ["128GB / 256GB / 512GB", "UK Used"], "Phone facts stay concise and preserve real condition");
  const laptop = { ...product, category: "MacBooks", name: "MacBook Air (M5)", model: "MacBook Air", generation: "M5", specs: ["Memory options: 16GB, 24GB", "Unnecessary long detail"], storage: ["512GB", "1TB"] };
  assert.deepEqual(presentation.storeCardFacts(laptop), ["M5", "16GB, 24GB", "512GB / 1TB"], "Laptop cards show only chip, memory and storage");
  assert.deepEqual(presentation.storeCardFacts({ ...product, category: "Accessories", storage: ["USB-C / 40W"], condition: "To Confirm" }), ["USB-C / 40W", "Condition to confirm"], "Accessory facts use stored connector information");

  const ownerPhoto = { src: "https://catalogue.example/storage/v1/object/public/product-images/store/real-phone.webp", alt: "Owner's original phone photo" };
  const form = productEditor.productToForm({ ...product, available: false, archived: false, priceOnRequest: false, images: [ownerPhoto], stockStatus: "In Stock" });
  const saved = (changes) => repository.rowToProduct(repository.productToRow(productEditor.formToProduct({ ...form, ...changes }, [])));
  const galleryFixture = {
    ...product,
    images: [
      ownerPhoto,
      { src: "https://catalogue.example/storage/v1/object/public/product-images/store/real-phone-back.webp", alt: "Owner's back view" },
    ],
    primaryImageIndex: 1,
  };
  const galleryEditForm = productEditor.productToForm(galleryFixture);
  assert.ok(galleryEditForm.images.every((image) => image.id), "Legacy gallery assignments receive stable IDs when the editor opens");
  const galleryAfterUnrelatedEdit = repository.rowToProduct(repository.productToRow(
    productEditor.formToProduct({ ...galleryEditForm, name: "Renamed product", price: "9999", stockQuantity: "3" }, [galleryFixture])
  ));
  assert.deepEqual(
    galleryAfterUnrelatedEdit.images.map(({ src, alt }) => ({ src, alt })),
    galleryFixture.images.map(({ src, alt }) => ({ src, alt })),
    "Editing product name, price, or quantity preserves the full gallery and its ordering"
  );
  assert.deepEqual(
    galleryAfterUnrelatedEdit.images.map((image) => image.id),
    galleryEditForm.images.map((image) => image.id),
    "Unrelated product edits preserve the stable IDs assigned to gallery items"
  );
  assert.equal(galleryAfterUnrelatedEdit.primaryImageIndex, 1, "Unrelated product edits preserve the selected primary image");
  const reorderedGallery = repository.rowToProduct(repository.productToRow(
    productEditor.formToProduct({
      ...galleryEditForm,
      images: [...galleryEditForm.images].reverse(),
      primaryImageIndex: 0,
    }, [galleryFixture])
  ));
  assert.deepEqual(
    reorderedGallery.images.map((image) => image.id),
    [...galleryEditForm.images].reverse().map((image) => image.id),
    "Gallery reorder changes presentation order without replacing image identities"
  );
  assert.equal(reorderedGallery.images[reorderedGallery.primaryImageIndex].id, galleryEditForm.images[1].id, "Reordered galleries retain the selected primary image by identity");
  const visible = (inventory) => inventory.filter((item) => !item.archived && item.available !== false).filter(catalogueDiscovery.isAppleCatalogueProduct);
  const published = saved({ available: true, price: "4500", condition: "Brand New" });
  assert.equal(visible([saved({}), published]).length, 1, "Only the published admin record appears in Store");
  assert.equal(visible([saved({ available: true, archived: true })]).length, 0, "Archived products stay hidden");
  assert.equal(visible([saved({ available: true, brand: "Samsung", category: "Phones & Tablets" })]).length, 0, "Unrelated marketplace inventory is not merged into Store");
  assert.equal(published.price, 4500, "Admin confirmed pricing remains unchanged");
  assert.equal(saved({ available: true, priceOnRequest: true }).priceOnRequest, true, "Admin contact-price state survives save/load");
  assert.equal(productImages.resolveProductImage(published).src, ownerPhoto.src, "The Brand New owner-uploaded image retains priority");
  assert.equal(productImages.resolveProductImage(saved({ available: true, price: "4500" })), undefined, "Unclassified legacy UK Used assignments remain hidden after catalogue save/load");
  const cleanCase = { ...product, slug: "apple-magsafe-iphone-case", name: "Apple MagSafe iPhone Case", category: "Accessories", condition: "To Confirm", images: [{ src: "/old-gold-case.webp", alt: "Old render" }] };
  assert.equal(productImages.resolveProductImage(cleanCase)?.src, productImages.resolveCatalogueProductImage(cleanCase)?.src, "Accessory cards and details share the clean catalogue image");
  assert.notEqual(productImages.resolveProductImage(cleanCase)?.src, cleanCase.images[0].src, "Old seeded gold accessory art is not rendered");
  const missingCleanPhoto = { ...cleanCase, slug: "apple-20w-usb-c-power-adapter" };
  assert.equal(productImages.resolveProductImage(missingCleanPhoto), undefined, "Accessories without a clean local asset use the existing placeholder");
  assert.equal(productImages.resolveProductImage({ ...missingCleanPhoto, images: [ownerPhoto] })?.src, ownerPhoto.src, "A real uploaded photo still overrides the placeholder");
  assert.ok(shopSource.includes("activeProducts.filter(isAppleCatalogueProduct)"), "Store preserves its existing inventory selector");
  assert.ok(shopSource.includes("<StoreMoreToLoveCarousel products={products} />") || shopSource.includes("<StorePageRenderer products={products} />"), "Store keeps the new favorites rail connected to the real catalogue");
  assert.ok(shopSource.includes("<StorePageRenderer products={products} />"), "Store renders sections dynamically via StorePageRenderer");
  assert.equal(shopSource.includes('id="all-products"'), false, "Store landing no longer renders the lower inventory grid");
  assert.ok(shopSource.includes("<Navigate to={categoryPath[category]} replace />"), "Older category deep links resolve to existing family routes");
  assert.ok(cardSource.includes("productStoryPath(family, product.slug)"), "Learn More routes to the editorial product experience");
  assert.ok(cardSource.includes("productBuyPath(family, product.slug)"), "Buy and View Pricing route to the purchasing experience");
  assert.ok(cardSource.includes("isProductPurchasable(product)"), "Direct cart actions retain existing availability checks");
  assert.equal(cardSource.includes("Enquiry only"), false, "Disabled enquiry buttons are replaced by real Learn More and View Pricing actions");
}
