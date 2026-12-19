import { IProduct, IProductPricing } from '../models/product.model.js';
import { getApplicablePrice } from '@ornate/pricing-utils';
import type { PublicProduct, AdminProduct } from '@ornate/types';

function serializeDeal(deal: IProductPricing['deal']) {
  if (!deal || !deal.isActive || !deal.startDate || !deal.endDate) {
    return null;
  }
  return {
    isActive: Boolean(deal.isActive),
    startDate: deal.startDate instanceof Date ? deal.startDate.toISOString() : new Date(deal.startDate).toISOString(),
    endDate: deal.endDate instanceof Date ? deal.endDate.toISOString() : new Date(deal.endDate).toISOString(),
    maxQtyPerOrder: deal.maxQtyPerOrder ?? null,
  };
}

function safeIsoString(date: Date | string | undefined): string {
  if (!date) return new Date().toISOString();
  if (date instanceof Date) return date.toISOString();
  return new Date(date).toISOString();
}

type ProductSerializable = IProduct | (Record<string, any> & Pick<IProduct, 'name' | 'slug' | 'sku' | 'pricing' | 'stock' | 'status' | 'isPublished'>);

/**
 * Serializes a product for public customer-facing APIs.
 * NEVER includes inwardPrice.
 */
export function serializePublicProduct(product: ProductSerializable): PublicProduct {
  const deal = serializeDeal(product.pricing.deal);
  const pricing = getApplicablePrice({
    mrp: product.pricing.mrp,
    sellingPrice: product.pricing.sellingPrice,
    dealPrice: product.pricing.dealPrice ?? null,
    deal,
  });

  const categoryObj = product.category as any;
  const categoryId = categoryObj
    ? (categoryObj._id ? categoryObj._id.toString() : categoryObj.toString())
    : '';
  const categoryName =
    categoryObj && categoryObj.name
      ? String(categoryObj.name)
      : ((product as any).categoryName ? String((product as any).categoryName) : '');

  const subcatObj = (product as any).subcategory;
  const subcategoryId =
    (product as any).subcategoryId ||
    (subcatObj ? (subcatObj._id ? subcatObj._id.toString() : subcatObj.toString()) : undefined);
  const subcategoryName =
    (product as any).subcategoryName ||
    (subcatObj && subcatObj.name ? String(subcatObj.name) : undefined);

  const effectiveSellerId = (product as any).sellerId || (product as any).storeId;

  return {
    id: (product._id ?? product.id).toString(),
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    brand: product.brand,
    shortDescription: product.shortDescription,
    longDescription: product.longDescription,
    categoryId,
    categoryName,
    subcategoryId,
    subcategoryName,
    images: product.images ?? [],
    pricing,
    stock: product.stock,
    assignedStock: (product as any).assignedStock ?? (effectiveSellerId ? product.stock : 0),
    unassignedStock: (product as any).unassignedStock ?? (effectiveSellerId ? 0 : product.stock),
    assignmentStatus: (product as any).assignmentStatus ?? (effectiveSellerId ? 'assigned' : 'unassigned'),
    attributes: product.attributes ?? [],
    variants: product.variants ?? [],
    status: product.status,
    isPublished: product.isPublished,
    isFeatured: Boolean(product.isFeatured),
    seoTitle: product.seoTitle,
    seoDescription: product.seoDescription,
    netQuantity: product.netQuantity || undefined,
    weight: product.weight,
    dimensions: product.dimensions,
    sellerId: (product as any).sellerId || (product as any).storeId,
    sellerName: (product as any).sellerName || (product as any).storeName,
    storeId: (product as any).sellerId || (product as any).storeId,
    storeName: (product as any).sellerName || (product as any).storeName,
    createdAt: safeIsoString(product.createdAt),
    updatedAt: safeIsoString(product.updatedAt),
  };
}

/**
 * Serializes a product for admin APIs.
 * Includes inwardPrice — must only be called behind auth + finance_manager+ guards.
 */
export function serializeAdminProduct(product: ProductSerializable): AdminProduct {
  const deal = serializeDeal(product.pricing.deal);
  const applicablePrice = getApplicablePrice({
    mrp: product.pricing.mrp,
    sellingPrice: product.pricing.sellingPrice,
    dealPrice: product.pricing.dealPrice ?? null,
    deal,
  });

  return {
    ...serializePublicProduct(product),
    pricing: {
      ...applicablePrice,
      mrp: product.pricing.mrp,
      baseSellingPrice: product.pricing.baseSellingPrice ?? null,
      gstRate: product.pricing.gstRate ?? 18,
      gstAmount: product.pricing.gstAmount ?? null,
      sellingPrice: product.pricing.sellingPrice,
      baseDealPrice: product.pricing.baseDealPrice ?? null,
      dealGstAmount: product.pricing.dealGstAmount ?? null,
      dealPrice: product.pricing.dealPrice ?? null,
      inwardPrice: product.pricing.inwardPrice,
      gstIncludedInInput: Boolean((product.pricing as any).gstIncludedInInput),
      deal,
    },
    lowStockThreshold: product.lowStockThreshold,
    taxClass: product.taxClass,
  };
}
