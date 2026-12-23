import { lazy, Suspense, useEffect, useRef } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AdminAuthProvider } from "./admin/AdminAuth";
import { ProtectedAdminRoute } from "./admin/ProtectedAdminRoute";
import { Footer } from "./components/Footer";
import { Header } from "./components/Header";
import { BagDrawer } from "./components/BagReview";
import { BuyJourneyProvider } from "./context/BuyJourneyContext";
import { WhatsAppButton } from "./components/WhatsAppButton";
import { AdminLayout } from "./layouts/AdminLayout";
import { isAdminHostname } from "./config/adminHost";
import { useSiteMotion } from "./motion/useSiteMotion";

const AboutPage = lazy(() => import("./pages/AboutPage").then((module) => ({ default: module.AboutPage })));
const AccountPage = lazy(() => import("./pages/AccountPage").then((module) => ({ default: module.AccountPage })));
const AdminDashboardPage = lazy(() => import("./pages/admin/AdminDashboardPage").then((module) => ({ default: module.AdminDashboardPage })));
const AdminLoginPage = lazy(() => import("./pages/admin/AdminLoginPage").then((module) => ({ default: module.AdminLoginPage })));
const AdminMfaPage = lazy(() => import("./pages/admin/AdminMfaPage").then((module) => ({ default: module.AdminMfaPage })));
const AdminResetPasswordPage = lazy(() => import("./pages/admin/AdminResetPasswordPage").then((module) => ({ default: module.AdminResetPasswordPage })));
const AdminSectionPage = lazy(() => import("./pages/admin/AdminSectionPage").then((module) => ({ default: module.AdminSectionPage })));
const AdminHomepagePreviewPage = lazy(() => import("./pages/admin/AdminHomepagePreviewPage").then((module) => ({ default: module.AdminHomepagePreviewPage })));
const AdminOrderDetailPage = lazy(() => import("./pages/admin/AdminOrderDetailPage").then((module) => ({ default: module.AdminOrderDetailPage })));
const CartPage = lazy(() => import("./pages/CartPage").then((module) => ({ default: module.CartPage })));
const CheckoutPage = lazy(() => import("./pages/CheckoutPage").then((module) => ({ default: module.CheckoutPage })));
const CategoryPage = lazy(() => import("./pages/CategoryPage").then((module) => ({ default: module.CategoryPage })));
const ContactPage = lazy(() => import("./pages/ContactPage").then((module) => ({ default: module.ContactPage })));
const DeviceRequestPage = lazy(() => import("./pages/DeviceRequestPage").then((module) => ({ default: module.DeviceRequestPage })));
const FAQPage = lazy(() => import("./pages/FAQPage").then((module) => ({ default: module.FAQPage })));
import { HomePage } from "./pages/HomePage";
const InstallmentPage = lazy(() => import("./pages/InstallmentPage").then((module) => ({ default: module.InstallmentPage })));
const MobilePhonesPage = lazy(() => import("./pages/MobilePhonesPage").then((module) => ({ default: module.MobilePhonesPage })));
const ElectronicsPage = lazy(() => import("./pages/ElectronicsPage").then((module) => ({ default: module.ElectronicsPage })));
const RepairsPage = lazy(() => import("./pages/RepairsPage").then((module) => ({ default: module.RepairsPage })));
const GiftCardsPage = lazy(() => import("./pages/GiftCardsPage").then((module) => ({ default: module.GiftCardsPage })));
const ReferFriendPage = lazy(() => import("./pages/ReferFriendPage").then((module) => ({ default: module.ReferFriendPage })));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage").then((module) => ({ default: module.NotFoundPage })));
const OrderSuccessPage = lazy(() => import("./pages/OrderSuccessPage").then((module) => ({ default: module.OrderSuccessPage })));
const OrderTrackingPage = lazy(() => import("./pages/OrderTrackingPage").then((module) => ({ default: module.OrderTrackingPage })));
const OthersPage = lazy(() => import("./pages/OthersPage").then((module) => ({ default: module.OthersPage })));
const ProductDetailsPage = lazy(() => import("./pages/ProductDetailsPage").then((module) => ({ default: module.ProductDetailsPage })));
const ProductFamilyPage = lazy(() => import("./pages/ProductFamilyPage").then((module) => ({ default: module.ProductFamilyPage })));
const ProductStoryPage = lazy(() => import("./pages/ProductStoryPage").then((module) => ({ default: module.ProductStoryPage })));
const ProductBuyPage = lazy(() => import("./pages/ProductBuyPage").then((module) => ({ default: module.ProductBuyPage })));
const SellTradePage = lazy(() => import("./pages/SellTradePage").then((module) => ({ default: module.SellTradePage })));
const ShopPage = lazy(() => import("./pages/ShopPage").then((module) => ({ default: module.ShopPage })));
const ShoppingInformationPage = lazy(() => import("./pages/ShoppingInformationPage").then((module) => ({ default: module.ShoppingInformationPage })));
const UkUsedMarketplacePage = lazy(() => import("./pages/UkUsedMarketplacePage").then((module) => ({ default: module.UkUsedMarketplacePage })));
const MacLaunchPage = lazy(() => import("./pages/MacLaunchPage").then((module) => ({ default: module.MacLaunchPage })));
const OffersPage = lazy(() => import("./pages/OffersPage").then((module) => ({ default: module.OffersPage })));
const AppleHomeViewBuyPage = lazy(() =>
  import("./pages/AppleHomeViewBuyPage").then((module) => ({ default: module.AppleHomeViewBuyPage }))
);

import { CmsProvider } from "./cms/CmsContext";

export default function App() {
  const isAdminHost = isAdminHostname();

  if (isAdminHost) {
    return (
      <CmsProvider>
        <AdminAuthProvider>
          <Suspense fallback={<RouteLoading />}>
            <Routes>
              <Route path="/" element={<Navigate to="/admin" replace />} />
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route path="/admin/mfa" element={<AdminMfaPage />} />
              <Route path="/admin/reset-password" element={<AdminResetPasswordPage />} />
              <Route element={<ProtectedAdminRoute />}>
                <Route path="/admin/homepage-preview" element={<AdminHomepagePreviewPage />} />
                <Route path="/admin" element={<AdminLayout />}>
                  <Route index element={<AdminDashboardPage />} />
                  <Route path="products" element={<AdminSectionPage section="products" />} />
                  <Route path="pricing" element={<Navigate to="/admin/products" replace />} />
                  <Route path="orders" element={<AdminSectionPage section="orders" />} />
                  <Route path="orders/:orderId" element={<AdminOrderDetailPage />} />
                  <Route path="media" element={<AdminSectionPage section="media" />} />
                  <Route path="homepage" element={<AdminSectionPage section="homepage" />} />
                  <Route path="learn-more" element={<AdminSectionPage section="learn-more" />} />
                  <Route path="storefront" element={<AdminSectionPage section="storefront" />} />
                  <Route path="store" element={<AdminSectionPage section="storefront" />} />
                  <Route path="store-page" element={<AdminSectionPage section="storefront" />} />
                  <Route path="services" element={<AdminSectionPage section="services" />} />
                  <Route path="pages" element={<AdminSectionPage section="pages" />} />
                  <Route path="trade-ins" element={<AdminSectionPage section="trade-ins" />} />
                  <Route path="service-requests" element={<AdminSectionPage section="service-requests" />} />
                  <Route path="device-requests" element={<AdminSectionPage section="device-requests" />} />
                  <Route path="contact-messages" element={<AdminSectionPage section="contact-messages" />} />
                  <Route path="reviews" element={<AdminSectionPage section="reviews" />} />
                  <Route path="promotions" element={<AdminSectionPage section="promotions" />} />
                  <Route path="settings" element={<AdminSectionPage section="settings" />} />
                  <Route path="account" element={<AdminSectionPage section="account" />} />
                </Route>
              </Route>
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Routes>
          </Suspense>
        </AdminAuthProvider>
      </CmsProvider>
    );
  }

  return (
    <CmsProvider>
      <Suspense fallback={<RouteLoading />}>
        <Routes>
          <Route path="*" element={<PublicShell />} />
        </Routes>
      </Suspense>
    </CmsProvider>
  );
}

function PublicShell() {
  const location = useLocation();
  const mainRef = useRef<HTMLElement | null>(null);
  useSiteMotion(mainRef, location.pathname);
  const isInstantCommerceRoute = /^\/(cart|bag|checkout|order-success|track-order)/i.test(location.pathname);

  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      // Strictly allow normal context menu in inputs, textareas, selects, links, editable elements, and buttons
      if (target.closest("input, textarea, select, [contenteditable='true'], a, button, .selectable")) {
        return;
      }
      // Deter casual right-click saving on presentation images, videos, and editorial surfaces
      if (target.closest("img, video, .editorial-story, .presentation-content, .public-shell")) {
        e.preventDefault();
      }
    };

    const handleDragStart = (e: DragEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.tagName === "IMG") {
        e.preventDefault();
      }
    };

    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("dragstart", handleDragStart);
    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("dragstart", handleDragStart);
    };
  }, []);

  return (
    <BuyJourneyProvider>
    <div className="public-shell min-h-screen bg-page text-ink">
      <Header />
      <BagDrawer />
      <main ref={mainRef} className="public-main">
        <div key={isInstantCommerceRoute ? "commerce" : location.pathname} className={isInstantCommerceRoute ? undefined : "bsg-route-transition"}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/store" element={<ShopPage />} />
          <Route path="/shop" element={<ShopPage />} />
          <Route path="/iphone" element={<ProductFamilyPage family="iphone" />} />
          <Route path="/mac" element={<ProductFamilyPage family="mac" />} />
          <Route path="/ipad" element={<ProductFamilyPage family="ipad" />} />
          <Route path="/watch" element={<ProductFamilyPage family="watch" />} />
          <Route path="/airpods" element={<ProductFamilyPage family="airpods" />} />
          <Route path="/accessories" element={<ProductFamilyPage family="accessories" />} />
          <Route path="/iphone/:slug" element={<ProductStoryPage family="iphone" />} />
          <Route path="/mac/mac-studio" element={<MacLaunchPage product="mac-studio" />} />
          <Route path="/mac/:slug" element={<ProductStoryPage family="mac" />} />
          <Route path="/ipad/:slug" element={<ProductStoryPage family="ipad" />} />
          <Route path="/watch/:slug" element={<ProductStoryPage family="watch" />} />
          <Route path="/airpods/:slug" element={<ProductStoryPage family="airpods" />} />
          <Route path="/accessories/:slug" element={<ProductStoryPage family="accessories" />} />
          <Route path="/learn-more/:slug" element={<ProductStoryPage family="custom" />} />
          <Route path="/campaigns/:slug" element={<ProductStoryPage family="custom" />} />
          <Route path="/gifts" element={<ProductStoryPage family="custom" forcedSlug="gifts-they-will-love" />} />
          <Route path="/apple-home-view" element={<Navigate to="/learn-more/apple-home-view" replace />} />
          <Route path="/macbook-neo" element={<Navigate to="/mac/macbook-neo" replace />} />
          <Route path="/shop/buy-iphone" element={<ProductFamilyPage family="iphone" catalogMode />} />
          <Route path="/shop/buy-iphone/:slug" element={<ProductBuyPage family="iphone" />} />
          <Route path="/shop/buy-mac" element={<ProductFamilyPage family="mac" catalogMode />} />
          <Route path="/shop/buy-mac/:slug" element={<ProductBuyPage family="mac" />} />
          <Route path="/shop/buy-ipad" element={<ProductFamilyPage family="ipad" catalogMode />} />
          <Route path="/shop/buy-ipad/:slug" element={<ProductBuyPage family="ipad" />} />
          <Route path="/shop/buy-watch" element={<ProductFamilyPage family="watch" catalogMode />} />
          <Route path="/shop/buy-watch/:slug" element={<ProductBuyPage family="watch" />} />
          <Route path="/shop/buy-airpods" element={<ProductFamilyPage family="airpods" catalogMode />} />
          <Route path="/shop/buy-airpods/:slug" element={<ProductBuyPage family="airpods" />} />
          <Route path="/shop/buy-accessories" element={<ProductFamilyPage family="accessories" catalogMode />} />
          <Route path="/shop/buy-accessory" element={<Navigate to="/shop/buy-accessories" replace />} />
          <Route path="/shop/buy-accessory/:slug" element={<ProductBuyPage family="accessories" />} />
          <Route path="/shop/buy-home-view" element={<AppleHomeViewBuyPage />} />
          <Route path="/buy-home-view" element={<Navigate to="/shop/buy-home-view" replace />} />
          <Route path="/shop/home-view" element={<Navigate to="/shop/buy-home-view" replace />} />
          <Route path="/iphones" element={<Navigate to="/iphone" replace />} />
          <Route path="/macbooks" element={<Navigate to="/mac" replace />} />
          <Route path="/ipads" element={<Navigate to="/ipad" replace />} />
          <Route path="/apple-watch" element={<Navigate to="/watch" replace />} />
          <Route path="/phones-tablets" element={<MobilePhonesPage />} />
          <Route path="/others" element={<OthersPage />} />
          <Route path="/uk-used" element={<UkUsedMarketplacePage />} />
          <Route path="/uk-used-devices" element={<Navigate to="/uk-used" replace />} />
          <Route path="/shop/uk-used" element={<Navigate to="/uk-used" replace />} />
          <Route path="/category/uk-used-devices" element={<Navigate to="/uk-used" replace />} />
          <Route path="/mobile-phones" element={<Navigate to="/phones-tablets" replace />} />
          <Route path="/electronics" element={<ElectronicsPage />} />
          <Route path="/mac-mini" element={<MacLaunchPage product="mac-mini" />} />
          <Route path="/mac-studio" element={<MacLaunchPage product="mac-studio" />} />
          <Route path="/installment" element={<InstallmentPage />} />
          <Route path="/installments" element={<Navigate to="/installment" replace />} />
          <Route path="/repairs" element={<RepairsPage />} />
          <Route path="/gift-cards" element={<GiftCardsPage />} />
          <Route path="/refer-a-friend" element={<ReferFriendPage />} />
          <Route path="/refer-friend" element={<Navigate to="/refer-a-friend" replace />} />
          <Route path="/product/:slug" element={<ProductDetailsPage />} />
          <Route path="/sell-your-device" element={<SellTradePage />} />
          <Route path="/sell-or-trade" element={<SellTradePage />} />
          <Route path="/trade-in" element={<RedirectPreservingSearch to="/sell-your-device" />} />
          <Route path="/sell-trade" element={<RedirectPreservingSearch to="/sell-your-device" />} />
          <Route path="/services" element={<Navigate to="/store" replace />} />
          <Route path="/pre-order" element={<DeviceRequestPage />} />
          <Route path="/device-request" element={<Navigate to="/pre-order" replace />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/support" element={<Navigate to="/contact" replace />} />
          <Route path="/offers" element={<OffersPage />} />
          <Route path="/special-offers" element={<Navigate to="/offers" replace />} />
          <Route path="/faq" element={<FAQPage />} />
          <Route path="/shopping-information" element={<ShoppingInformationPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/bag" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/order-success/:reference" element={<OrderSuccessPage />} />
          <Route path="/track-order" element={<OrderTrackingPage />} />
          <Route path="/track-order/:reference" element={<OrderTrackingPage />} />
          <Route path="/:categorySlug" element={<CategoryPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </div>
      </main>
      <Footer />
      <WhatsAppButton className="floating-whatsapp fixed z-40 px-4 py-3 shadow-2xl">Chat</WhatsAppButton>
    </div>
    </BuyJourneyProvider>
  );
}

function RedirectPreservingSearch({ to }: { to: string }) {
  const { search } = useLocation();
  return <Navigate to={`${to}${search}`} replace />;
}

function RouteLoading() {
  return (
    <div className="route-loading" role="status" aria-live="polite">
      Loading Buy & Sell GH...
    </div>
  );
}
