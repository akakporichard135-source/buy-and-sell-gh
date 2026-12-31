import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

export async function testWordBreaksAndResponsive(projectRoot) {
  // 1. Verify index.css safeguards
  const indexCss = await readFile(path.join(projectRoot, "src/index.css"), "utf8");
  assert.ok(!indexCss.includes("overflow-wrap: anywhere"), "src/index.css contains zero occurrences of overflow-wrap: anywhere");
  assert.match(indexCss, /Universal Typography & Word-Breaking Integrity Safeguards/i, "src/index.css has universal typography safeguards");
  assert.match(indexCss, /\.trust-card,\s*\.contact-card\s*\{[\s\S]*overflow-wrap:\s*break-word;[\s\S]*word-break:\s*normal;/i, "Trust cards prevent mid-word letter splitting");
  assert.match(indexCss, /footer a,\s*footer p\s*\{[\s\S]*overflow-wrap:\s*break-word;[\s\S]*word-break:\s*normal;/i, "Footer copy prevents mid-word letter splitting");
  assert.match(indexCss, /\.sr-only\s*\{[\s\S]*position:\s*absolute\s*!important;[\s\S]*clip:\s*rect\(0,\s*0,\s*0,\s*0\)\s*!important;/i, "sr-only utility is properly defined with zero-footprint clipping");

  // 2. Verify admin.css safeguards
  const adminCss = await readFile(path.join(projectRoot, "src/styles/admin.css"), "utf8");
  assert.match(adminCss, /\.admin-nav-link\s*\{[\s\S]*white-space:\s*nowrap;[\s\S]*word-break:\s*keep-all;/i, "Admin nav links never break text vertically");
  assert.match(adminCss, /\.admin-data-table\s*\{[\s\S]*min-width:\s*860px;/i, "Admin tables guarantee comfortable min-width to avoid column squishing");
  assert.match(adminCss, /\.admin-data-table th\s*\{[\s\S]*word-break:\s*keep-all;/i, "Admin table headers prevent word breaking");

  // 3. Verify public button safeguards
  const homeRefCss = await readFile(path.join(projectRoot, "src/styles/homepage-reference.css"), "utf8");
  assert.match(homeRefCss, /\.home-ref-button\s*\{[\s\S]*white-space:\s*nowrap;[\s\S]*word-break:\s*keep-all;/i, "Homepage action buttons never break words across lines");

  const buyExpCss = await readFile(path.join(projectRoot, "src/styles/apple-buy-experience.css"), "utf8");
  assert.match(buyExpCss, /\.apple-buy-mobile-btn\s*\{[\s\S]*white-space:\s*nowrap;[\s\S]*word-break:\s*keep-all;/i, "Mobile buy action button never breaks words across lines");

  // 4. Verify editorial and component style safeguards
  const editorialCss = await readFile(path.join(projectRoot, "src/styles/editorial-product-story.css"), "utf8");
  assert.ok(!editorialCss.includes("overflow-wrap: anywhere"), "editorial-product-story.css has zero overflow-wrap: anywhere");

  const phonesCss = await readFile(path.join(projectRoot, "src/styles/phones-tablets.css"), "utf8");
  assert.ok(!phonesCss.includes("overflow-wrap: anywhere"), "phones-tablets.css has zero overflow-wrap: anywhere");

  const bagReviewCss = await readFile(path.join(projectRoot, "src/styles/bag-review.css"), "utf8");
  assert.ok(!bagReviewCss.includes("overflow-wrap: anywhere"), "bag-review.css has zero overflow-wrap: anywhere");

  // 4b. Verify mobile checkout summary row prevents label word-splitting (e.g. "Fulfilment" at 390px)
  const checkoutCss = await readFile(path.join(projectRoot, "src/styles/apple-bag-checkout.css"), "utf8");
  assert.match(
    checkoutCss,
    /\.apple-bag-summary-row\s*\{[\s\S]*gap:\s*16px;/i,
    "apple-bag-checkout.css gives summary rows clean horizontal breathing room"
  );
  assert.match(
    checkoutCss,
    /\.apple-bag-summary-row\s*>\s*span:first-child\s*\{[\s\S]*flex-shrink:\s*0;[\s\S]*white-space:\s*nowrap;[\s\S]*word-break:\s*keep-all;/i,
    "apple-bag-checkout.css prevents checkout summary labels (e.g. Fulfilment) from breaking mid-word on mobile"
  );
  assert.match(
    checkoutCss,
    /\.apple-bag-summary-row\s*>\s*span:last-child\s*\{[\s\S]*text-align:\s*right;[\s\S]*min-width:\s*0;/i,
    "apple-bag-checkout.css right-aligns and wraps checkout summary values cleanly"
  );

  // 4c. Verify Admin Media Library background fetch is gated on an authenticated Supabase session
  const cmsRepoTs = await readFile(path.join(projectRoot, "src/cms/supabaseCmsRepository.ts"), "utf8");
  assert.match(
    cmsRepoTs,
    /export const hasAuthenticatedSupabaseSession\b[\s\S]*client\.auth\.getSession\(\)/,
    "supabaseCmsRepository.ts defines hasAuthenticatedSupabaseSession using auth.getSession()"
  );
  assert.match(
    cmsRepoTs,
    /export const fetchMediaLibrary[\s\S]*?if\s*\(!\(await hasAuthenticatedSupabaseSession\(supabase\)\)\)\s*return local;/,
    "fetchMediaLibrary gates database reads on an authenticated Supabase session"
  );
  const cmsContextTsx = await readFile(path.join(projectRoot, "src/cms/CmsContext.tsx"), "utf8");
  assert.match(
    cmsContextTsx,
    /hasAuthSession\s*\?\s*fetchMediaLibrary\(\)/,
    "CmsContext gates background fetchMediaLibrary calls on an authenticated session"
  );
  assert.match(
    cmsContextTsx,
    /onAuthStateChange\(/,
    "CmsContext re-hydrates Admin slices automatically once sign-in / MFA completes"
  );

  // 4d. Verify Admin Product Editor exposes Short Summary so short_description stays editable and never goes stale
  const adminProductManagerTsx = await readFile(path.join(projectRoot, "src/pages/admin/AdminProductManager.tsx"), "utf8");
  assert.match(
    adminProductManagerTsx,
    /id="admin-product-short-description"[\s\S]*value=\{form\.shortDescription\}[\s\S]*update\("shortDescription"/,
    "AdminProductManager exposes editable Short Summary field bound to form.shortDescription"
  );
  assert.match(
    adminProductManagerTsx,
    /shortDescription:\s*form\.shortDescription\.trim\(\)\s*\|\|\s*undefined,/,
    "AdminProductManager clears blank shortDescription so product saves fall back cleanly to description"
  );

  // 5. Verify honeypot field in SuccessForm does not cause container overflow
  const successFormTsx = await readFile(path.join(projectRoot, "src/components/SuccessForm.tsx"), "utf8");
  assert.match(successFormTsx, /name="website"[\s\S]*position:\s*"absolute"[\s\S]*clip:\s*"rect\(0,\s*0,\s*0,\s*0\)"/, "Honeypot input has inline position: absolute clipping to protect document width");

  // 6. Mobile UI/UX audit regression safeguards (viewport-fit, landscape, 320px overflow, touch targets, Admin mobile)
  const indexHtml = await readFile(path.join(projectRoot, "index.html"), "utf8");
  assert.match(indexHtml, /viewport-fit=cover/i, "index.html enables viewport-fit=cover for mobile safe-area insets");

  const ukUsedCss = await readFile(path.join(projectRoot, "src/styles/uk-used-marketplace.css"), "utf8");
  assert.match(ukUsedCss, /@media \(max-width:\s*820px\)[\s\S]*\.bsg-ukused-controls-band\s*\{[\s\S]*position:\s*static;/i, "UK Used filter band unsticks on mobile so it does not consume half the viewport");

  assert.match(checkoutCss, /\.apple-checkout-step-num\s*\{[\s\S]*flex-shrink:\s*0;[\s\S]*white-space:\s*nowrap;/i, "Checkout step numbers never stack vertically on mobile");
  assert.match(checkoutCss, /\.apple-checkout-option-cards\s*\{[\s\S]*minmax\(min\(240px,\s*100%\),\s*1fr\)/i, "Checkout/Trade-In option cards stay within 320px viewport width");
  assert.match(checkoutCss, /\.trade-in-form-panel\s*\{/i, "Master Trade-In form panel uses responsive padding rules");

  assert.match(checkoutCss, /\.bag-drawer-root,\s*\.apple-bag-drawer-root\s*\{[\s\S]*z-index:\s*1100;/i, "Bag drawer stacks cleanly above the global header");
  assert.match(checkoutCss, /@media \(max-height:\s*540px\)[\s\S]*\.bag-drawer,\s*\.apple-bag-drawer\s*\{[\s\S]*overflow-y:\s*auto;/i, "Bag drawer in apple-bag-checkout.css remains scrollable in landscape viewports");
  assert.match(bagReviewCss, /@media \(max-height:\s*540px\)[\s\S]*\.bag-drawer\s*\{[\s\S]*overflow-y:\s*auto;/i, "Bag drawer remains scrollable in landscape viewports");

  assert.match(buyExpCss, /\.apple-buy-lightbox-dialog\s*\{[\s\S]*max-height:\s*92dvh;/i, "Buy gallery lightbox respects dynamic viewport height");
  assert.match(buyExpCss, /@media \(max-height:\s*540px\)[\s\S]*\.apple-buy-lightbox-stage/i, "Buy gallery lightbox adapts cleanly to landscape viewports");
  assert.match(buyExpCss, /\.apple-buy-cards-grid\s*\{[\s\S]*minmax\(min\(220px,\s*100%\),\s*1fr\)/i, "Buy option card grid prevents 320px horizontal overflow");
  assert.match(buyExpCss, /\.apple-buy-swatch-btn::after\s*\{[\s\S]*inset:\s*-6px;/i, "Color swatches provide >=44px touch target hit area");

  const iphoneCss = await readFile(path.join(projectRoot, "src/styles/iphone-page.css"), "utf8");
  assert.match(iphoneCss, /@media \(max-width:\s*768px\)[\s\S]*\.iphone-chapter-paddle\s*\{[\s\S]*display:\s*none;/i, "iPhone chapter paddles hide on touch mobile to prevent label overlap");
  const watchCss = await readFile(path.join(projectRoot, "src/styles/watch-page.css"), "utf8");
  assert.match(watchCss, /@media \(max-width:\s*768px\)[\s\S]*\.watch-chapter-paddle\s*\{[\s\S]*display:\s*none;/i, "Watch chapter paddles hide on touch mobile to prevent label overlap");

  const mobilePremiumCss = await readFile(path.join(projectRoot, "src/styles/mobile-premium.css"), "utf8");
  assert.match(mobilePremiumCss, /\.public-shell:has\(\.apple-buy-mobile-bar\)\s*\.floating-whatsapp/i, "Floating WhatsApp button yields to sticky Buy mobile bar");
  assert.match(mobilePremiumCss, /\.public-shell:has\(\.bsg-cfg-mobile-bar\)\s*\.floating-whatsapp/i, "Floating WhatsApp button yields to sticky Configurator mobile bar");

  const pdpTsx = await readFile(path.join(projectRoot, "src/pages/ProductDetailsPage.tsx"), "utf8");
  assert.match(pdpTsx, /product\.batteryHealth\?\.trim\(\)\s*\|\|\s*"Confirm selected unit"/, "ProductDetailsPage falls back cleanly when batteryHealth is an empty string");

  const bellTsx = await readFile(path.join(projectRoot, "src/admin/AdminNotificationBell.tsx"), "utf8");
  assert.match(bellTsx, /-top-1 -right-1/, "Admin notification unread badge is offset outside the bell icon");
  const inquiriesTsx = await readFile(path.join(projectRoot, "src/pages/admin/AdminInquiriesPage.tsx"), "utf8");
  assert.match(inquiriesTsx, /data-testid="admin-inquiries-mobile-list"/, "Admin Service Requests renders a mobile-friendly card layout below md");

  console.log("Word-breaking, typography, and responsive safeguards passed successfully!");
}
