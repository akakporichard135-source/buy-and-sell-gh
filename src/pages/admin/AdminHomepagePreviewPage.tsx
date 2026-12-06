import { ArrowLeft, Monitor, Smartphone, Tablet } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useCms } from "../../cms/CmsContext";
import { defaultHomepageSections } from "../../cms/defaultCmsData";
import {
  HOMEPAGE_PREVIEW_SESSION_KEY_LEGACY,
  HOMEPAGE_PREVIEW_SESSION_KEY_MODULAR,
  readHomepagePreviewSnapshot,
} from "../../cms/homepagePreviewStorage";
import type { HomepageContent } from "../../cms/types";
import {
  HomepagePreviewFrame,
  type HomepagePreviewViewport,
} from "../../components/admin/HomepagePreviewFrame";

export {
  HOMEPAGE_PREVIEW_SESSION_KEY_LEGACY,
  HOMEPAGE_PREVIEW_SESSION_KEY_MODULAR,
};

export function AdminHomepagePreviewPage() {
  const [searchParams] = useSearchParams();
  const { homepage, homepageDraft, homepageLegacyDraft } = useCms();

  const requestedMode = searchParams.get("mode") === "modular" ? "modular" : "legacy";
  const isEmbedded = searchParams.get("embedded") === "1";

  const [sessionSnapshot, setSessionSnapshot] = useState<HomepageContent | null>(() =>
    readHomepagePreviewSnapshot(requestedMode)
  );
  const [viewportWidth, setViewportWidth] = useState<HomepagePreviewViewport>("full");

  useEffect(() => {
    const syncFromStorage = () => {
      setSessionSnapshot(readHomepagePreviewSnapshot(requestedMode));
    };
    syncFromStorage();
    window.addEventListener("storage", syncFromStorage);
    window.addEventListener("focus", syncFromStorage);
    return () => {
      window.removeEventListener("storage", syncFromStorage);
      window.removeEventListener("focus", syncFromStorage);
    };
  }, [requestedMode]);

  const savedDraft = requestedMode === "modular" ? homepageDraft : homepageLegacyDraft;
  const previewContent: HomepageContent =
    sessionSnapshot ||
    savedDraft ||
    (requestedMode === "modular"
      ? {
          ...homepage,
          layoutMode: "modular",
          sections:
            homepage.sections && homepage.sections.length > 0
              ? homepage.sections
              : defaultHomepageSections,
        }
      : {
          ...homepage,
          layoutMode: "legacy",
        });

  const previewSourceLabel = sessionSnapshot
    ? `Live ${requestedMode === "modular" ? "Modular" : "Homepage"} Draft Preview (Unsaved & Saved Edits)`
    : savedDraft
    ? `Saved ${requestedMode === "modular" ? "Modular" : "Homepage"} Draft Preview`
    : `Published ${requestedMode === "modular" ? "Modular" : "Homepage"} Layout Preview`;

  if (isEmbedded) {
    return (
      <HomepagePreviewFrame
        content={previewContent}
        viewportWidth="full"
        testId="admin-homepage-preview-embedded"
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col">
      <div
        className="sticky top-0 z-50 bg-[#0a0a0c] text-white border-b border-[#d4af37]/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
        data-testid="admin-homepage-preview-bar"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/admin/homepage"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition"
          >
            <ArrowLeft size={14} />
            <span>Back to Editor</span>
          </Link>
          <span
            data-testid="admin-homepage-preview-source-badge"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#d4af37]/20 text-[#f0cf78] border border-[#d4af37]/40"
          >
            {previewSourceLabel}
          </span>
          <span className="text-xs text-slate-300 hidden sm:inline">
            Public live storefront remains unchanged until published.
          </span>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1.5 bg-white/5 p-1 rounded-xl border border-white/10">
          {(
            [
              { id: "full", label: "Full Width", Icon: Monitor },
              { id: 1440, label: "1440px", Icon: Monitor },
              { id: 1024, label: "1024px", Icon: Monitor },
              { id: 834, label: "834px", Icon: Tablet },
              { id: 430, label: "430px", Icon: Smartphone },
              { id: 390, label: "390px", Icon: Smartphone },
              { id: 375, label: "375px", Icon: Smartphone },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={String(id)}
              type="button"
              data-testid={`full-preview-vp-${String(id)}`}
              onClick={() => setViewportWidth(id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                viewportWidth === id
                  ? "bg-[#d4af37] text-[#0a0a0c]"
                  : "text-slate-200 hover:bg-white/10"
              }`}
            >
              <Icon size={12} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div
        className={`flex-1 overflow-auto flex justify-center ${
          viewportWidth === "full" ? "bg-white" : "p-4 sm:p-6 bg-slate-900"
        }`}
      >
        <HomepagePreviewFrame
          content={previewContent}
          viewportWidth={viewportWidth}
          testId="admin-homepage-full-preview-canvas"
        />
      </div>
    </div>
  );
}
