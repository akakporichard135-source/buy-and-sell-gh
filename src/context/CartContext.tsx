import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useProductCatalog } from "../catalog/ProductCatalogContext";
import { getPublicPurchaseAction } from "../catalog/productPurchaseAction";
import { buildConditionLaneProduct } from "../catalog/variantConditionLane";
import type { CartItem, Product, ProductVariant } from "../types/product";
import type { CartPromotionResult, PromotionCampaign } from "../types/promotion";
import { addCartItem, cartItemKey, cartSubtotal, cartTotalItems, normalizeCartItems, removeCartItem, replaceCartItem, updateCartQuantity, isSoldOut, getItemEffectivePrice } from "./cartOperations";
import { resolveProductSelection } from "../utils/variantSelection";
import { evaluateCartPromotions, freeGiftToCartItem } from "../promotions/promotionEngine";
import { fetchPromotions, subscribeToPromotions } from "../promotions/supabasePromotionsRepository";

interface CartContextValue {
  items: CartItem[];
  effectiveItems: CartItem[];
  addItem: (
    product: Product,
    storage?: string,
    color?: string,
    quantity?: number,
    variant?: ProductVariant,
    colorImageSrc?: string,
    options?: Record<string, string>,
  ) => boolean;
  replaceItem: (
    originalKey: string,
    product: Product,
    storage: string,
    color: string,
    quantity: number,
    variant?: ProductVariant,
    colorImageSrc?: string,
    options?: Record<string, string>,
  ) => boolean;
  removeItem: (
    productId: string,
    storage: string,
    color: string,
    variantId?: string,
    itemKey?: string
  ) => void;
  updateQuantity: (
    productId: string,
    storage: string,
    color: string,
    quantity: number,
    variantId?: string,
    itemKey?: string
  ) => void;
  clearCart: () => void;
  toast: string | null;
  dismissToast: () => void;
  subtotal: number;
  rawSubtotal: number;
  discountAmount: number;
  totalItems: number;
  promotions: PromotionCampaign[];
  promotionResult: CartPromotionResult;
  refreshPromotions: () => Promise<void>;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);
const STORAGE_KEY = "buyandsell-gh-cart";

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { getProductBySlug, backendStatus, loading } = useProductCatalog();
  const [promotions, setPromotions] = useState<PromotionCampaign[]>([]);
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? normalizeCartItems(JSON.parse(saved)) : [];
    } catch {
      localStorage.removeItem(STORAGE_KEY);
      return [];
    }
  });
  const [toast, setToast] = useState<string | null>(null);

  const refreshPromotions = useCallback(async () => {
    const fresh = await fetchPromotions(false);
    setPromotions(fresh);
  }, []);

  // Load and subscribe to promotions
  useEffect(() => {
    void refreshPromotions();
    const unsubscribe = subscribeToPromotions(() => {
      void refreshPromotions();
    });
    return unsubscribe;
  }, [refreshPromotions]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      setToast("Cart could not be saved on this device.");
    }
  }, [items]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const resolveSelection = (
    product: Product,
    storage: string,
    color?: string,
    variant?: ProductVariant,
    options?: Record<string, string>,
  ) => {
    const conditionLane = options?.conditionLane === "brand-new" || options?.conditionLane === "uk-used"
      ? options.conditionLane
      : undefined;
    const selectedCondition = options?.condition;
    if (loading || (import.meta.env.PROD && backendStatus !== "supabase")) {
      setToast("Please wait for current product availability to load.");
      return null;
    }
    const liveProduct = getProductBySlug(product.slug);
    if (!liveProduct) {
      if (backendStatus === "supabase") {
        setToast("This product is not available in the current catalogue.");
        return null;
      }
      const fallbackResolution = resolveProductSelection(product, {
        storage,
        color,
        finish: options?.finish,
        chip: options?.chip,
        memory: options?.memory,
        screenSize: options?.screenSize ?? options?.caseSize,
        connectivity: options?.connectivity,
        appleModelIdentifier: options?.appleModelIdentifier,
        regionOfSale: options?.regionOfSale,
        simConfiguration: options?.simConfiguration,
        condition: selectedCondition,
        conditionLane,
        variantId: variant?.id,
      });
      if (!fallbackResolution.purchasable) {
        setToast(fallbackResolution.errorMessage || `${product.name} is currently unavailable.`);
        return null;
      }
      return {
        product,
        variant: fallbackResolution.variant,
        effectiveStock: fallbackResolution.effectiveStock,
        resolvedStorage: fallbackResolution.resolvedStorage,
      };
    }
    const laneProduct = conditionLane
      ? buildConditionLaneProduct(liveProduct, conditionLane)
      : null;
    const purchaseCheckTarget = laneProduct ?? liveProduct;
    if (
      liveProduct.archived ||
      liveProduct.available === false ||
      liveProduct.stockStatus === "Sold" ||
      (!laneProduct && isSoldOut(liveProduct))
    ) {
      setToast(`${liveProduct.name} is currently out of stock.`);
      return null;
    }
    if (getPublicPurchaseAction(purchaseCheckTarget) !== "buy") {
      setToast(`${liveProduct.name} is not configured for direct purchase yet.`);
      return null;
    }

    const resolution = resolveProductSelection(liveProduct, {
      storage,
      color,
      finish: options?.finish,
      chip: options?.chip,
      memory: options?.memory,
      screenSize: options?.screenSize ?? options?.caseSize,
      connectivity: options?.connectivity,
      appleModelIdentifier: options?.appleModelIdentifier,
      regionOfSale: options?.regionOfSale,
      simConfiguration: options?.simConfiguration,
      condition: selectedCondition,
      conditionLane,
      variantId: variant?.id,
    });

    if (!resolution.purchasable) {
      setToast(
        resolution.errorMessage ||
          "The selected configuration is currently unavailable."
      );
      return null;
    }

    // Preserve a readable title if the caller supplied a richer display title for the SAME live variant ID
    const resolvedVariant =
      resolution.variant && variant?.id === resolution.variant.id && variant.title
        ? { ...resolution.variant, title: variant.title }
        : resolution.variant;

    return {
      product: liveProduct,
      variant: resolvedVariant,
      effectiveStock: resolution.effectiveStock,
      resolvedStorage: resolution.resolvedStorage,
      conditionLane,
    };
  };

  // Reconcile cart items with authoritative database product IDs, live pricing, and stock when catalog loads
  useEffect(() => {
    if (loading) return;
    let adjustedNotice = "";
    setItems((currentItems) => {
      let changed = false;
      const nextItems = currentItems.flatMap((item) => {
        const catalogProd = getProductBySlug(item.product.slug);
        if (!catalogProd) {
          if (item.conditionLane || item.variantId) {
            changed = true;
            adjustedNotice = `${item.product.name} was removed because its saved configuration is no longer in the catalogue.`;
            return [];
          }
          return [item];
        }

        const conditionLane = item.conditionLane ?? (
          item.options?.conditionLane === "brand-new" || item.options?.conditionLane === "uk-used"
            ? item.options.conditionLane
            : undefined
        );

        const resolution = resolveProductSelection(catalogProd, {
          storage: item.storage,
          color: item.color,
          finish: item.options?.finish,
          chip: item.options?.chip,
          memory: item.options?.memory,
          screenSize: item.options?.screenSize ?? item.options?.caseSize,
          connectivity: item.options?.connectivity,
          appleModelIdentifier: item.options?.appleModelIdentifier,
          regionOfSale: item.options?.regionOfSale,
          simConfiguration: item.options?.simConfiguration,
          condition: item.selectedCondition ?? item.options?.condition,
          conditionLane,
          variantId: item.variantId,
        });

        if ((conditionLane || item.variantId) && (!resolution.purchasable || !resolution.variant)) {
          changed = true;
          adjustedNotice = `${item.product.name} was removed because its selected variant is no longer available in that condition.`;
          return [];
        }

        const livePrice = resolution.variant?.price ?? catalogProd.price;
        const liveStock = resolution.effectiveStock;
        const clampedQty =
          liveStock > 0 && item.quantity > liveStock ? liveStock : item.quantity;

        const idChanged = catalogProd.id !== item.product.id;
        const priceChanged =
          livePrice > 0 && livePrice !== getItemEffectivePrice(item);
        const stockChanged =
          (resolution.variant?.stockQuantity ?? catalogProd.stockQuantity) !==
            (item.variantStockQuantity ?? item.product.stockQuantity) ||
          clampedQty !== item.quantity;

        if (idChanged || priceChanged || stockChanged || item.conditionLane !== conditionLane) {
          changed = true;
          if (clampedQty !== item.quantity) {
            adjustedNotice = `Updated ${catalogProd.name} quantity to match live available stock (${liveStock}).`;
          } else if (priceChanged) {
            adjustedNotice = `Updated ${catalogProd.name} to the latest catalog price.`;
          }
          return {
            ...item,
            product: catalogProd,
            variantId: resolution.variant?.id ?? item.variantId,
            variantTitle: resolution.variant?.title ?? item.variantTitle,
            variantStockQuantity:
              resolution.variant?.stockQuantity ?? catalogProd.stockQuantity,
            conditionLane,
            selectedCondition: resolution.variant?.condition ?? item.selectedCondition,
            configuredPrice: livePrice > 0 ? livePrice : item.configuredPrice,
            quantity: clampedQty,
          };
        }
        return [item];
      });
      return changed ? nextItems : currentItems;
    });
    if (adjustedNotice) {
      setToast(adjustedNotice);
    }
  }, [getProductBySlug, loading]);

  const addItem = (
    product: Product,
    storage = product.storage[0] ?? "Standard",
    color = product.colors[0] ?? "Standard",
    quantity = 1,
    variant?: ProductVariant,
    colorImageSrc?: string,
    options?: Record<string, string>,
  ) => {
    const selection = resolveSelection(product, storage, color, variant, options);
    if (!selection) return false;
    const { product: currentProduct, variant: currentVariant, effectiveStock, resolvedStorage } = selection;
    const finalStorage = storage || resolvedStorage;
    const existingQuantity = items
      .filter((item) => item.product.id === currentProduct.id && item.storage === finalStorage && item.color === color &&
        (item.variantId ?? "") === (currentVariant?.id ?? ""))
      .reduce((sum, item) => sum + item.quantity, 0);
    const productQuantity = items
      .filter((item) => item.product.id === currentProduct.id)
      .reduce((sum, item) => sum + item.quantity, 0);
    if (currentVariant?.available === false || existingQuantity + quantity > effectiveStock ||
      (!selection.conditionLane && currentProduct.stockQuantity > 0 && productQuantity + quantity > currentProduct.stockQuantity)) {
      setToast(`Only ${effectiveStock} ${currentProduct.name} available right now.`);
      return false;
    }
    setItems((current) => addCartItem(current, currentProduct, finalStorage, color, quantity, currentVariant, colorImageSrc, options));
    setToast(`${currentProduct.name} added to cart.`);
    return true;
  };

  const replaceItem: CartContextValue["replaceItem"] = (
    originalKey, product, storage, color, quantity, variant, colorImageSrc, options,
  ) => {
    const requestedLane = options?.conditionLane === "brand-new" || options?.conditionLane === "uk-used"
      ? options.conditionLane
      : undefined;
    // Find the existing item by direct cartItemKey or by matching slug/variant
    const existing = items.find((item) =>
      cartItemKey(item) === originalKey ||
      (JSON.stringify([item.product.slug, item.storage, item.color, item.variantId ?? ""]) === originalKey && (item.conditionLane ?? undefined) === requestedLane) ||
      (item.product.slug === product.slug && item.storage === storage && item.color === color && (item.conditionLane ?? undefined) === requestedLane)
    );
    const targetKey = existing ? cartItemKey(existing) : originalKey;
    if (!existing && !items.some((item) => cartItemKey(item) === originalKey)) {
      setToast("This item is no longer in your bag. Review your bag before adding it again.");
      return false;
    }
    const selection = resolveSelection(product, storage, color, variant, options);
    if (!selection) return false;
    const { product: currentProduct, variant: currentVariant, effectiveStock, resolvedStorage } = selection;
    const finalStorage = storage || resolvedStorage;
    const existingQuantity = items
      .filter((item) => cartItemKey(item) !== targetKey && item.product.id === currentProduct.id &&
        item.storage === finalStorage && item.color === color && (item.variantId ?? "") === (currentVariant?.id ?? ""))
      .reduce((sum, item) => sum + item.quantity, 0);
    const productQuantity = items
      .filter((item) => cartItemKey(item) !== targetKey && item.product.id === currentProduct.id)
      .reduce((sum, item) => sum + item.quantity, 0);
    if (currentVariant?.available === false || existingQuantity + quantity > effectiveStock ||
      (!selection.conditionLane && productQuantity + quantity > currentProduct.stockQuantity)) {
      setToast(`${currentProduct.name} is not available in the selected quantity.`);
      return false;
    }
    setItems((current) => replaceCartItem(
      current, targetKey, currentProduct, finalStorage, color, quantity, currentVariant, colorImageSrc, options,
    ));
    setToast(`${currentProduct.name} updated in your bag.`);
    return true;
  };

  const removeItem = (
    productId: string,
    storage: string,
    color: string,
    variantId?: string,
    itemKey?: string
  ) => {
    setItems((current) => removeCartItem(current, productId, storage, color, variantId, itemKey));
  };

  const updateQuantity = (
    productId: string,
    storage: string,
    color: string,
    quantity: number,
    variantId?: string,
    itemKey?: string
  ) => {
    setItems((current) =>
      updateCartQuantity(current, productId, storage, color, quantity, variantId, itemKey)
    );
  };

  const promotionResult = useMemo(() => {
    return evaluateCartPromotions(items, promotions);
  }, [items, promotions]);

  const effectiveItems = useMemo(() => {
    // 1. Map standard items with any calculated discount
    const enrichedStandardItems = items.map((item) => {
      const key = cartItemKey(item);
      const discount = promotionResult.itemDiscounts[key] || 0;
      if (discount > 0) {
        return {
          ...item,
          promotionalDiscount: discount,
          originalPrice: item.configuredPrice || item.product.price,
        } as CartItem;
      }
      return item;
    });

    // 2. Append free gifts
    const giftCartItems = promotionResult.freeGifts.map((gift) => {
      const catalogProd = getProductBySlug(gift.productSlug);
      return freeGiftToCartItem(gift, catalogProd);
    });

    return [...enrichedStandardItems, ...giftCartItems];
  }, [items, promotionResult, getProductBySlug]);

  const rawSubtotal = useMemo(() => cartSubtotal(items), [items]);
  const subtotal = promotionResult.finalSubtotal;
  const totalItems = useMemo(() => cartTotalItems(items), [items]);

  const cartActions = useMemo(
    () => ({
      addItem,
      replaceItem,
      removeItem,
      updateQuantity,
    }),
    [getProductBySlug, backendStatus, loading, items, toast],
  );

  const value = useMemo(
    () => ({
      items,
      effectiveItems,
      addItem: cartActions.addItem,
      replaceItem: cartActions.replaceItem,
      removeItem: cartActions.removeItem,
      updateQuantity: cartActions.updateQuantity,
      clearCart: () => setItems([]),
      toast,
      dismissToast: () => setToast(null),
      subtotal,
      rawSubtotal,
      discountAmount: promotionResult.totalDiscount,
      totalItems,
      promotions,
      promotionResult,
      refreshPromotions,
    }),
    [items, effectiveItems, toast, subtotal, rawSubtotal, promotionResult, totalItems, promotions, cartActions, refreshPromotions],
  );

  return (
    <CartContext.Provider value={value}>
      {children}
      {toast && (
        <div className="cart-toast" role="status" aria-live="polite">
          <span>{toast}</span>
          <button type="button" aria-label="Dismiss notification" onClick={() => setToast(null)}>
            Dismiss
          </button>
        </div>
      )}
    </CartContext.Provider>
  );
}

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used inside CartProvider");
  }
  return context;
};
