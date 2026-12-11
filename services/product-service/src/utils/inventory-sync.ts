import { InventoryItem, InventoryMovement } from '../models/inventory.model.js';
import { Product } from '../models/product.model.js';
import { createLogger } from '@ornate/logger';

const log = createLogger('inventory-sync');

export interface SyncInventoryOptions {
  reason?: string;
  performedBy?: string;
  movementType?: 'restock' | 'adjustment';
}

/**
 * Ensures an InventoryItem document exists and matches the Product's stock, SKU, name, and threshold.
 * Records an InventoryMovement entry whenever the stock quantity changes or is initialized.
 */
export async function syncProductToInventory(
  product: {
    _id?: any;
    id?: string;
    sku: string;
    name: string;
    stock?: number;
    lowStockThreshold?: number;
  },
  options: SyncInventoryOptions = {},
): Promise<void> {
  const productId = String(product._id || product.id || '').trim();
  if (!productId) return;

  const qty = Math.max(0, Number(product.stock ?? 0));
  const threshold = Math.max(0, Number(product.lowStockThreshold ?? 5));
  const sku = String(product.sku || `SKU-${productId}`).toUpperCase().trim();
  const productName = String(product.name || 'Product').trim();
  const performedBy = options.performedBy || 'System';

  try {
    const existing = await InventoryItem.findOne({ productId, variantId: null });
    if (!existing) {
      await InventoryItem.create({
        productId,
        variantId: null,
        sku,
        productName,
        quantity: qty,
        reserved: 0,
        available: qty,
        lowStockThreshold: threshold,
      });

      if (qty > 0) {
        await InventoryMovement.create({
          productId,
          variantId: null,
          sku,
          type: options.movementType || 'restock',
          delta: qty,
          balanceBefore: 0,
          balanceAfter: qty,
          reason: options.reason || 'Initial product stock sync',
          performedBy,
        });
      }
      return;
    }

    const beforeQty = existing.quantity;
    const delta = qty - beforeQty;

    existing.sku = sku;
    existing.productName = productName;
    existing.quantity = qty;
    existing.lowStockThreshold = threshold;
    existing.available = Math.max(0, qty - existing.reserved);
    await existing.save();

    if (delta !== 0) {
      await InventoryMovement.create({
        productId,
        variantId: null,
        sku,
        type: options.movementType || (delta > 0 ? 'restock' : 'adjustment'),
        delta,
        balanceBefore: beforeQty,
        balanceAfter: qty,
        reason: options.reason || 'Product stock updated',
        performedBy,
      });
    }
  } catch (err) {
    log.warn({ err, productId, sku }, 'Failed to sync product to inventory');
  }
}

/**
 * Syncs any products missing from InventoryItem into the inventory collection.
 */
export async function syncMissingProductsToInventory(performedBy = 'System Backfill'): Promise<{
  checked: number;
  created: number;
}> {
  const products = await Product.find({})
    .select('_id sku name stock lowStockThreshold')
    .lean();

  if (products.length === 0) {
    return { checked: 0, created: 0 };
  }

  const existingItems = await InventoryItem.find({ variantId: null })
    .select('productId')
    .lean();
  const existingSet = new Set(existingItems.map((it) => String(it.productId)));

  const itemsToInsert: any[] = [];
  const movementsToInsert: any[] = [];

  for (const prod of products) {
    const productId = String(prod._id);
    if (existingSet.has(productId)) continue;

    const qty = Math.max(0, Number(prod.stock ?? 0));
    const threshold = Math.max(0, Number(prod.lowStockThreshold ?? 5));
    const sku = String(prod.sku || `SKU-${productId}`).toUpperCase().trim();
    const productName = String(prod.name || 'Product').trim();

    itemsToInsert.push({
      productId,
      variantId: null,
      sku,
      productName,
      quantity: qty,
      reserved: 0,
      available: qty,
      lowStockThreshold: threshold,
    });

    if (qty > 0) {
      movementsToInsert.push({
        productId,
        variantId: null,
        sku,
        type: 'restock',
        delta: qty,
        balanceBefore: 0,
        balanceAfter: qty,
        reason: 'Initial catalog sync to Live Inventory',
        performedBy,
      });
    }
  }

  if (itemsToInsert.length > 0) {
    await InventoryItem.insertMany(itemsToInsert, { ordered: false }).catch((err) => {
      log.warn({ err }, 'Partial insert warning during missing products inventory sync');
    });
  }
  if (movementsToInsert.length > 0) {
    await InventoryMovement.insertMany(movementsToInsert, { ordered: false }).catch((err) => {
      log.warn({ err }, 'Partial movement insert warning during inventory sync');
    });
  }

  return { checked: products.length, created: itemsToInsert.length };
}
