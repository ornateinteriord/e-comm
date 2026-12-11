import { Request, Response, NextFunction } from 'express';
import { InventoryItem, InventoryMovement } from '../models/inventory.model.js';
import { Product } from '../models/product.model.js';
import { syncMissingProductsToInventory } from '../utils/inventory-sync.js';
import { buildDateRangeCondition } from '../utils/date-filter.js';

export async function checkStock(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { items } = req.body;
    if (!Array.isArray(items)) {
      res.status(400).json({ success: false, error: { code: 'INVALID_INPUT', message: 'items array required.' } });
      return;
    }

    const normalizedItems = items as Array<{ productId: string; variantId?: string; quantity: number; sku?: string; name?: string }>;
    if (normalizedItems.length === 0) {
      res.json({ success: true, data: { isAvailable: true, items: [] } });
      return;
    }

    const invDocs = await InventoryItem.find({
      $or: normalizedItems.map((it) => ({
        productId: it.productId,
        variantId: it.variantId || null,
      })),
    })
      .select('productId variantId available')
      .lean();

    const invMap = new Map<string, number>();
    for (const inv of invDocs) {
      invMap.set(`${inv.productId}:${inv.variantId || ''}`, inv.available);
    }

    const results = normalizedItems.map((item) => {
      const key = `${item.productId}:${item.variantId || ''}`;
      // If inventory item doesn't exist yet, assume in stock for dev (or 50)
      const available = invMap.has(key) ? invMap.get(key)! : 50;
      return {
        productId: item.productId,
        variantId: item.variantId || null,
        requested: item.quantity,
        available,
        isSufficient: available >= item.quantity,
      };
    });

    const allSufficient = results.every((r) => r.isSufficient);
    res.json({ success: true, data: { isAvailable: allSufficient, items: results } });
  } catch (err) {
    next(err);
  }
}

export async function reserveStock(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { items } = req.body;
    if (!Array.isArray(items)) {
      res.status(400).json({ success: false, error: { code: 'INVALID_INPUT', message: 'items array required.' } });
      return;
    }

    if (items.length > 0) {
      const existingInvs = await InventoryItem.find({
        $or: items.map((it: any) => ({
          productId: it.productId,
          variantId: it.variantId || null,
        })),
      }).lean();
      const invMap = new Map(existingInvs.map((inv: any) => [`${inv.productId}:${inv.variantId || ''}`, inv]));
      const performedBy = req.user?.email || 'System';
      const movements: Array<Record<string, unknown>> = [];
      const bulkOps: any[] = [];

      for (const item of items) {
        const key = `${item.productId}:${item.variantId || ''}`;
        const existing = invMap.get(key);
        if (!existing) {
          const newDoc = {
            productId: item.productId,
            variantId: item.variantId || null,
            sku: item.sku || `SKU-${item.productId}`,
            productName: item.name || 'Product',
            quantity: 100,
            reserved: item.quantity,
            available: Math.max(0, 100 - item.quantity),
          };
          invMap.set(key, newDoc);
          bulkOps.push({ insertOne: { document: newDoc } });

          movements.push({
            productId: item.productId,
            variantId: item.variantId || null,
            sku: newDoc.sku,
            type: 'reservation',
            delta: item.quantity,
            balanceBefore: 100,
            balanceAfter: newDoc.available,
            reason: 'Order checkout reservation',
            performedBy,
          });
        } else {
          const before = existing.available;
          existing.reserved += item.quantity;
          existing.available = Math.max(0, existing.quantity - existing.reserved);
          if (existing._id) {
            bulkOps.push({
              updateOne: {
                filter: { _id: existing._id },
                update: { $set: { reserved: existing.reserved, available: existing.available } },
              },
            });
          }

          movements.push({
            productId: item.productId,
            variantId: item.variantId || null,
            sku: existing.sku,
            type: 'reservation',
            delta: item.quantity,
            balanceBefore: before,
            balanceAfter: existing.available,
            reason: 'Order checkout reservation',
            performedBy,
          });
        }
      }

      await Promise.all([
        bulkOps.length > 0 ? InventoryItem.bulkWrite(bulkOps, { ordered: false }) : Promise.resolve(),
        movements.length > 0 ? InventoryMovement.insertMany(movements) : Promise.resolve(),
      ]);
    }

    res.json({ success: true, message: 'Stock reserved successfully.' });
  } catch (err) {
    next(err);
  }
}

export async function deductStock(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { items } = req.body;
    if (!Array.isArray(items)) {
      res.status(400).json({ success: false, error: { code: 'INVALID_INPUT', message: 'items array required.' } });
      return;
    }

    if (items.length > 0) {
      const existingInvs = await InventoryItem.find({
        $or: items.map((it: any) => ({
          productId: it.productId,
          variantId: it.variantId || null,
        })),
      }).lean();
      const invMap = new Map(existingInvs.map((inv: any) => [`${inv.productId}:${inv.variantId || ''}`, inv]));
      const performedBy = req.user?.email || 'System';
      const movements: Array<Record<string, unknown>> = [];
      const bulkOps: any[] = [];

      for (const item of items) {
        const inv = invMap.get(`${item.productId}:${item.variantId || ''}`);
        if (inv) {
          const before = inv.quantity;
          inv.quantity = Math.max(0, inv.quantity - item.quantity);
          inv.reserved = Math.max(0, inv.reserved - item.quantity);
          inv.available = Math.max(0, inv.quantity - inv.reserved);
          bulkOps.push({
            updateOne: {
              filter: { _id: inv._id },
              update: {
                $set: {
                  quantity: inv.quantity,
                  reserved: inv.reserved,
                  available: inv.available,
                },
              },
            },
          });

          movements.push({
            productId: item.productId,
            variantId: item.variantId || null,
            sku: inv.sku,
            type: 'sale',
            delta: -item.quantity,
            balanceBefore: before,
            balanceAfter: inv.quantity,
            reason: 'Order confirmed sale',
            performedBy,
          });
        }
      }

      await Promise.all([
        bulkOps.length > 0 ? InventoryItem.bulkWrite(bulkOps, { ordered: false }) : Promise.resolve(),
        movements.length > 0 ? InventoryMovement.insertMany(movements) : Promise.resolve(),
      ]);
    }

    res.json({ success: true, message: 'Stock deducted successfully.' });
  } catch (err) {
    next(err);
  }
}

// ---- Admin Endpoints ----
export async function adminListInventory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20)));
    const { search, lowStockOnly, dateFrom, dateTo } = req.query;

    if (page === 1 && !search) {
      await syncMissingProductsToInventory(req.user?.email || 'Auto Sync');
    }

    const filter: Record<string, unknown> = {};
    if (search) {
      const escaped = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { productName: { $regex: escaped, $options: 'i' } },
        { sku: { $regex: escaped, $options: 'i' } },
      ];
    }
    if (lowStockOnly === 'true') {
      filter.$expr = { $lte: ['$quantity', '$lowStockThreshold'] };
    }
    const dateRange = buildDateRangeCondition(dateFrom, dateTo);
    if (dateRange) {
      filter.updatedAt = dateRange;
    }

    const [items, total] = await Promise.all([
      InventoryItem.find(filter)
        .sort({ quantity: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      InventoryItem.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: {
        items,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasNextPage: page * limit < total,
          hasPrevPage: page > 1,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function adminAdjustStock(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { productId, variantId, delta, reason, type = 'adjustment' } = req.body;
    if (!productId || delta === undefined) {
      res.status(400).json({ success: false, error: { code: 'INVALID_INPUT', message: 'productId and delta required.' } });
      return;
    }

    let inv = await InventoryItem.findOne({ productId, variantId: variantId || null });
    if (!inv) {
      inv = await InventoryItem.create({
        productId,
        variantId: variantId || null,
        sku: req.body.sku || `SKU-${productId}`,
        productName: req.body.productName || 'Product',
        quantity: 0,
        reserved: 0,
        available: 0,
      });
    }

    const before = inv.quantity;
    inv.quantity = Math.max(0, inv.quantity + Number(delta));
    inv.available = Math.max(0, inv.quantity - inv.reserved);
    await inv.save();

    await InventoryMovement.create({
      productId,
      variantId: variantId || null,
      sku: inv.sku,
      type: type as any,
      delta: Number(delta),
      balanceBefore: before,
      balanceAfter: inv.quantity,
      reason: reason || 'Manual adjustment by admin',
      performedBy: req.user?.email || 'Admin',
    });

    if (!variantId) {
      await Product.findByIdAndUpdate(productId, { $set: { stock: inv.quantity } }).catch(() => {});
    }

    res.json({ success: true, data: inv, message: 'Stock adjusted successfully.' });
  } catch (err) {
    next(err);
  }
}

export async function adminListMovements(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20)));
    const { productId, type, search, dateFrom, dateTo } = req.query;

    const filter: Record<string, unknown> = {};
    if (productId) filter.productId = productId;
    if (type && type !== 'all') filter.type = type;
    const dateRange = buildDateRangeCondition(dateFrom, dateTo);
    if (dateRange) {
      filter.createdAt = dateRange;
    }
    if (search) {
      const escaped = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { sku: { $regex: escaped, $options: 'i' } },
        { reason: { $regex: escaped, $options: 'i' } },
        { performedBy: { $regex: escaped, $options: 'i' } },
        { type: { $regex: escaped, $options: 'i' } },
      ];
    }

    const [items, total] = await Promise.all([
      InventoryMovement.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      InventoryMovement.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: {
        items,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasNextPage: page * limit < total,
          hasPrevPage: page > 1,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}
