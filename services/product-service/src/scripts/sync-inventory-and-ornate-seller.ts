import dotenv from 'dotenv';
import path from 'node:path';
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

import mongoose from 'mongoose';
import { Category } from '../models/category.model.js';
import { syncMissingProductsToInventory } from '../utils/inventory-sync.js';

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI not found in environment');
    process.exit(1);
  }

  await mongoose.connect(uri, {
    dbName: process.env.PRODUCT_DB_NAME ?? 'ornate_products',
  });

  // 1. Sync all existing products into Live Inventory
  const invResult = await syncMissingProductsToInventory('Initial Product-to-Inventory Sync');
  console.log(`Inventory sync complete: checked ${invResult.checked} products, created ${invResult.created} inventory items.`);

  // 2. Update Ornate Interior Decor (SLR00003) to have all subcategories of Furnitures
  const furnitureRoot = await Category.findOne({
    parent: null,
    $or: [{ name: /furniture/i }, { slug: /furniture/i }],
  }).lean();

  if (!furnitureRoot) {
    console.warn('Furnitures root category not found in ornate_products.categories');
  } else {
    const furnitureSubcats = await Category.find({
      parent: furnitureRoot._id,
      isActive: { $ne: false },
    })
      .sort({ order: 1, name: 1 })
      .lean();

    const subIds = furnitureSubcats.map((sc) => sc._id.toString());
    const subNames = furnitureSubcats.map((sc) => String(sc.name));
    const subSlugs = furnitureSubcats.map((sc) => String(sc.slug));

    const client = typeof (mongoose.connection as any).getClient === 'function'
      ? (mongoose.connection as any).getClient()
      : (mongoose.connection as any).client;
    const authDb = client ? client.db(process.env.AUTH_DB_NAME ?? 'ornate_auth') : null;

    if (authDb) {
      const sellerFilter = {
        $or: [
          { sellerId: 'SLR00003' },
          { storeId: 'SLR00003' },
          { name: /Ornate Interior Decor/i },
        ],
      };

      const updateDoc = {
        $set: {
          categoryId: furnitureRoot._id.toString(),
          categoryName: furnitureRoot.name,
          categorySlug: furnitureRoot.slug,
          assignAllSubcategories: true,
          subcategoryIds: subIds,
          subcategoryNames: subNames,
          subcategorySlugs: subSlugs,
          subcategoryName: subNames.length > 0 ? `All Subcategories (${subNames.length})` : 'All Subcategories',
          subcategorySlug: 'all',
          updatedAt: new Date(),
        },
        $unset: {
          subcategoryId: '',
        },
      };

      const storesRes = await authDb.collection('stores').updateMany(sellerFilter, updateDoc);
      const sellersRes = await authDb.collection('sellers').updateMany(sellerFilter, updateDoc).catch(() => ({ matchedCount: 0, modifiedCount: 0 }));

      console.log(
        `Ornate Interior Decor updated: stores matched=${storesRes.matchedCount}, modified=${storesRes.modifiedCount}; sellers matched=${sellersRes.matchedCount}, modified=${sellersRes.modifiedCount}; subcategories (${subIds.length}): ${subNames.join(', ')}`,
      );
    }
  }

  await mongoose.disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error('Sync script failed:', err);
  process.exit(1);
});
