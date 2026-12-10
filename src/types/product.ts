export type ProductCategory =
  | "Phones"
  | "Mobile Phones"
  | "Phones & Tablets"
  | "iPhones"
  | "Tablets"
  | "iPads"
  | "Watches"
  | "Apple Watches"
  | "Audio"
  | "AirPods"
  | "Laptops"
  | "MacBooks"
  | "Game Consoles"
  | "Accessories"
  | "Electronics"
  | "Others"
  | "UK Used Devices"
  | "Brand New Devices";

export type MainWebsiteSection =
  | "Mac"
  | "iPad"
  | "iPhone"
  | "Watch"
  | "AirPods"
  | "Accessories"
  | "Others";

export type ProductBrand = string;

export type ProductCondition = "Brand New" | "UK Used" | "Excellent" | "Very Good" | "To Confirm";
export type StockStatus = "In Stock" | "Low Stock" | "Out of Stock" | "Sold";

import type { ImagePresentationConfig } from "../cms/types";

export interface ProductImage {
  src: string;
  alt: string;
  imagePresentation?: ImagePresentationConfig;
}

export interface ProductVariant {
  id: string;
  productId: string;
  title: string;
  sku?: string;
  storage?: string;
  condition: ProductCondition;
  screenSize?: string;
  chip?: string;
  memory?: string;
  connectivity?: string;
  finish?: string;
  glass?: string;
  price: number;
  previousPrice?: number | null;
  isSale?: boolean;
  stockStatus: StockStatus;
  stockQuantity: number;
  available: boolean;
  position: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  category: ProductCategory;
  subcategory?: string;
  mainWebsiteSection?: MainWebsiteSection;
  brand: ProductBrand;
  model: string;
  generation?: string;
  price: number;
  previousPrice?: number;
  oldPrice?: number;
  priceOnRequest?: boolean;
  variants?: ProductVariant[];
  storage: string[];
  condition: ProductCondition;
  colors: string[];
  defaultColor?: string;
  colorImages?: Record<string, string>;
  stockStatus: StockStatus;
  stockQuantity: number;
  imageTone: string;
  badge?: string;
  badges?: string[];
  isPopular?: boolean;
  isNewArrival?: boolean;
  isFeatured?: boolean;
  popular?: boolean;
  newArrival?: boolean;
  featured?: boolean;
  available?: boolean;
  tags?: string[];
  images: ProductImage[];
  thumbnail?: string;
  primaryImageIndex?: number;
  batteryHealth?: string;
  faceIdStatus?: string;
  simStatus?: string;
  warrantyInfo?: string;
  warranty?: string;
  deliveryNote?: string;
  deliveryInfo?: string;
  conditionReport?: string[];
  description: string;
  shortDescription?: string;
  specs: string[];
  specifications?: string[];
  box: string[];
  includedItems?: string[];
  archived?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CartItem {
  product: Product;
  storage: string;
  color: string;
  quantity: number;
  options?: Record<string, string>;
  variantId?: string;
  variantTitle?: string;
  variantStockQuantity?: number;
  configuredPrice?: number;
  originalPrice?: number | null;
  colorImageSrc?: string;
}

