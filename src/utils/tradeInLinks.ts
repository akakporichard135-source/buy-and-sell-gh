export const TRADE_IN_CANONICAL_PATH = "/sell-your-device";

export type TradeInDesiredAction = "Sell" | "Trade-In";

export interface TradeInLinkOptions {
  action?: "sell" | "trade-in";
  productName?: string;
  productSlug?: string;
  storage?: string;
  color?: string;
  source?: string;
}

export interface TradeInEntryContext {
  desiredAction: TradeInDesiredAction;
  targetProductName: string;
  targetProductSlug: string;
  targetStorage: string;
  targetColor: string;
  entrySource: string;
  hasProductContext: boolean;
  formattedTargetProduct: string;
}

/**
 * Builds a canonical `/sell-your-device` URL preserving product & action context
 * so every Trade-In / Sell Your Device entry point across the website leads to
 * the exact same unified customer experience.
 */
export function buildTradeInUrl(options?: TradeInLinkOptions): string {
  if (!options) return TRADE_IN_CANONICAL_PATH;
  const params = new URLSearchParams();
  const productName = options.productName?.trim();
  const productSlug = options.productSlug?.trim();
  const storage = options.storage?.trim();
  const color = options.color?.trim();
  const source = options.source?.trim();

  const resolvedAction =
    options.action || (productName || productSlug ? "trade-in" : undefined);

  if (resolvedAction) params.set("action", resolvedAction);
  if (productName) params.set("product", productName);
  if (productSlug) params.set("slug", productSlug);
  if (storage && storage.toLowerCase() !== "standard") params.set("storage", storage);
  if (color && color.toLowerCase() !== "standard") params.set("color", color);
  if (source) params.set("source", source);

  const query = params.toString();
  return query ? `${TRADE_IN_CANONICAL_PATH}?${query}` : TRADE_IN_CANONICAL_PATH;
}

/**
 * Parses URL search parameters from both new (`/sell-your-device?action=trade-in&product=...`)
 * and legacy (`/sell-or-trade?mode=upgrade`, `?mode=sell`) links into a normalized context
 * for the unified Trade-In / Sell Your Device page.
 */
export function parseTradeInContext(searchParams: URLSearchParams): TradeInEntryContext {
  const rawAction = (
    searchParams.get("action") ||
    searchParams.get("mode") ||
    searchParams.get("intent") ||
    ""
  )
    .trim()
    .toLowerCase();

  const targetProductName = (
    searchParams.get("product") ||
    searchParams.get("targetProduct") ||
    searchParams.get("upgradeTo") ||
    searchParams.get("model") ||
    ""
  ).trim();

  const targetProductSlug = (
    searchParams.get("slug") ||
    searchParams.get("productSlug") ||
    ""
  ).trim();

  const targetStorage = (searchParams.get("storage") || "").trim();
  const targetColor = (searchParams.get("color") || "").trim();
  const entrySource = (searchParams.get("source") || "").trim();

  const isTradeIn =
    rawAction === "trade-in" ||
    rawAction === "tradein" ||
    rawAction === "upgrade" ||
    rawAction === "swap" ||
    Boolean(targetProductName || targetProductSlug);

  const desiredAction: TradeInDesiredAction =
    rawAction === "sell" && !targetProductName && !targetProductSlug
      ? "Sell"
      : isTradeIn
      ? "Trade-In"
      : "Sell";

  const specParts = [targetStorage, targetColor].filter(
    (part) => Boolean(part) && part.toLowerCase() !== "standard"
  );
  const formattedTargetProduct = targetProductName
    ? specParts.length > 0
      ? `${targetProductName} (${specParts.join(" · ")})`
      : targetProductName
    : "";

  return {
    desiredAction,
    targetProductName,
    targetProductSlug,
    targetStorage,
    targetColor,
    entrySource,
    hasProductContext: Boolean(formattedTargetProduct),
    formattedTargetProduct,
  };
}
