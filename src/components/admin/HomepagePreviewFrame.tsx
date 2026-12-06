import { AlertTriangle } from "lucide-react";
import { Component, type ErrorInfo, type MouseEvent, type ReactNode } from "react";
import type { HomepageContent } from "../../cms/types";
import { getPublicOrigin, isAdminHostname } from "../../config/adminHost";
import { BuyJourneyProvider } from "../../context/BuyJourneyContext";
import { HomePage } from "../../pages/HomePage";
import { BagDrawer } from "../BagReview";
import { Footer } from "../Footer";
import { Header } from "../Header";

export type HomepagePreviewViewport = "full" | 1440 | 1024 | 834 | 430 | 390 | 375;

interface PreviewErrorBoundaryState {
  errorMessage: string | null;
}

class PreviewErrorBoundary extends Component<
  { children: ReactNode },
  PreviewErrorBoundaryState
> {
  state: PreviewErrorBoundaryState = { errorMessage: null };

  static getDerivedStateFromError(error: Error): PreviewErrorBoundaryState {
    return { errorMessage: error?.message || "Unexpected rendering error in homepage preview." };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[HomepagePreviewFrame] Preview render error:", error, info);
  }

  render() {
    if (this.state.errorMessage) {
      return (
        <div
          role="alert"
          data-testid="homepage-preview-error-fallback"
          className="p-8 text-center bg-white text-slate-900 space-y-3"
        >
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-rose-100 text-rose-700">
            <AlertTriangle size={20} />
          </div>
          <h3 className="text-sm font-bold">Unable to render homepage preview</h3>
          <p className="text-xs text-slate-600 max-w-md mx-auto">{this.state.errorMessage}</p>
          <button
            type="button"
            onClick={() => this.setState({ errorMessage: null })}
            className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
          >
            Retry Preview
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export function resolvePreviewPublicHref(rawHref: string): string {
  const clean = (rawHref || "").trim();
  if (!clean) return getPublicOrigin();
  if (/^https?:\/\//i.test(clean) || clean.startsWith("mailto:") || clean.startsWith("tel:")) {
    return clean;
  }
  const normalizedPath = clean.startsWith("/") ? clean : `/${clean}`;
  return `${getPublicOrigin()}${normalizedPath}`;
}

interface HomepagePreviewFrameProps {
  content: HomepageContent;
  viewportWidth: HomepagePreviewViewport;
  testId?: string;
}

/**
 * Renders the real Storefront Homepage directly in React inside an isolated,
 * responsive preview container — with ZERO <iframe> usage so production
 * CSP (`frame-src 'none'; frame-ancestors 'none'`) and `X-Frame-Options: DENY`
 * never block Admin previews while keeping clickjacking protection intact.
 */
export function HomepagePreviewFrame({
  content,
  viewportWidth,
  testId = "homepage-live-preview-canvas",
}: HomepagePreviewFrameProps) {
  const numericWidth = viewportWidth === "full" ? undefined : viewportWidth;
  const isMobilePreview = typeof numericWidth === "number" && numericWidth <= 768;
  const isTabletPreview =
    typeof numericWidth === "number" && numericWidth > 768 && numericWidth <= 1024;
  const viewportCategory = isMobilePreview
    ? "mobile"
    : isTabletPreview
    ? "tablet"
    : "desktop";

  // Prevent internal storefront <Link> clicks inside the Admin preview from hijacking
  // the Admin React Router (where non-/admin routes redirect back to /admin and discard unsaved edits).
  const handlePreviewLinkCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (!isAdminHostname()) return;
    const target = event.target as HTMLElement | null;
    const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
    if (!anchor) return;

    const rawHref = anchor.getAttribute("href") || "";
    if (!rawHref || rawHref.startsWith("#")) return;
    // Allow explicit external links or links already configured to open in a new tab
    if (anchor.target === "_blank" && /^https?:\/\//i.test(rawHref)) return;
    // Allow genuine admin navigation links if any
    if (rawHref.startsWith("/admin")) return;

    event.preventDefault();
    event.stopPropagation();
    const publicUrl = resolvePreviewPublicHref(rawHref);
    window.open(publicUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <div
      data-testid={testId}
      data-preview-viewport={viewportCategory}
      data-preview-width={String(viewportWidth)}
      onClickCapture={handlePreviewLinkCapture}
      style={{
        width: viewportWidth === "full" ? "100%" : `${viewportWidth}px`,
        maxWidth: "100%",
      }}
      className={`admin-homepage-preview-frame ${
        isMobilePreview
          ? "is-admin-preview-mobile"
          : isTabletPreview
          ? "is-admin-preview-tablet"
          : "is-admin-preview-desktop"
      } bg-white rounded-xl border border-slate-600 shadow-2xl overflow-y-auto overflow-x-hidden relative`}
    >
      <PreviewErrorBoundary>
        <BuyJourneyProvider>
          <div className="public-shell min-h-full bg-page text-ink">
            <Header />
            <BagDrawer />
            <main className="public-main">
              <HomePage
                overrideContent={content}
                isAdminDraftPreview
                previewViewportWidth={numericWidth}
              />
            </main>
            <Footer />
          </div>
        </BuyJourneyProvider>
      </PreviewErrorBoundary>
    </div>
  );
}
