import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { Category } from '../models/category.model.js';
import { Product } from '../models/product.model.js';
import { serializePublicProduct } from '../utils/product.serializer.js';

function getAuthDatabase(): any {
  const conn: any = mongoose.connection;
  const client = typeof conn.getClient === 'function' ? conn.getClient() : conn.client;
  const dbName = process.env.AUTH_DB_NAME ?? 'ornate_auth';
  return client ? client.db(dbName) : mongoose.connection.useDb(dbName).db;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toUniqueStrings(values: Array<unknown>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of values) {
    if (val === null || val === undefined) continue;
    const str = String(val).trim();
    if (!str || seen.has(str)) continue;
    seen.add(str);
    out.push(str);
  }
  return out;
}

function buildRefQuery(refs: string[]): Record<string, unknown> | null {
  if (refs.length === 0) return null;
  const objectIds = refs
    .filter((ref) => mongoose.Types.ObjectId.isValid(ref))
    .map((ref) => new mongoose.Types.ObjectId(ref));
  const orClauses: Record<string, unknown>[] = [{ slug: { $in: refs } }];
  if (objectIds.length > 0) {
    orClauses.unshift({ _id: { $in: objectIds } });
  }
  return { isActive: { $ne: false }, $or: orClauses };
}

async function findActiveSeller(storeIdParam: string): Promise<any | null> {
  const authDb = getAuthDatabase();
  const upperId = storeIdParam.toUpperCase();
  const caseInsensitiveRegex = new RegExp(`^${escapeRegex(storeIdParam)}$`, 'i');

  const orClauses: Record<string, unknown>[] = [
    { sellerId: storeIdParam },
    { storeId: storeIdParam },
    { sellerId: upperId },
    { storeId: upperId },
    { sellerId: caseInsensitiveRegex },
    { storeId: caseInsensitiveRegex },
  ];
  if (mongoose.Types.ObjectId.isValid(storeIdParam)) {
    orClauses.push({ _id: new mongoose.Types.ObjectId(storeIdParam) });
  }

  const query = {
    $or: orClauses,
    isActive: true,
    status: { $ne: 'suspended' },
  };

  const fromStores = await authDb.collection('stores').findOne(query);
  if (fromStores) return fromStores;

  return authDb
    .collection('sellers')
    .findOne(query)
    .catch(() => null);
}

function formatCategorySummary(cat: any) {
  const id = String(cat._id);
  return {
    id,
    _id: id,
    name: String(cat.name || ''),
    slug: String(cat.slug || ''),
    description: cat.description ? String(cat.description) : '',
    image: cat.image ? String(cat.image) : '',
    order: Number(cat.order ?? 0),
    parentId: cat.parent ? String(cat.parent) : null,
  };
}

function sortCategoryDocs<T extends { order?: number; name?: string }>(docs: T[]): T[] {
  return [...docs].sort((a, b) => {
    const orderDiff = Number(a.order ?? 0) - Number(b.order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return String(a.name || '').localeCompare(String(b.name || ''));
  });
}

/**
 * GET /api/v1/public/sellers/:storeId/catalog
 * GET /api/v1/sellers/:storeId/catalog
 * GET /api/v1/seller/:storeId/catalog
 * Public unauthenticated endpoint returning a seller's profile, connected root categories,
 * connected subcategories, and each subcategory's active published product details.
 */
export async function getPublicSellerCatalog(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const storeIdParam = String(req.params.storeId || req.params.sellerId || '').trim();
    if (!storeIdParam) {
      res.status(400).json({
        success: false,
        error: { code: 'SELLER_ID_REQUIRED', message: 'Seller or store ID is required.' },
      });
      return;
    }

    const seller = await findActiveSeller(storeIdParam);
    if (!seller) {
      res.status(404).json({
        success: false,
        error: { code: 'SELLER_NOT_FOUND', message: 'Seller/store not found.' },
      });
      return;
    }

    const effectiveStoreId = String(seller.sellerId || seller.storeId || seller._id);
    const idVariants = toUniqueStrings([seller.sellerId, seller.storeId, String(seller._id)]);

    // 1. Collect all category & subcategory references linked to this seller
    const rawRootRefs = toUniqueStrings([
      ...(Array.isArray(seller.categoryIds) ? seller.categoryIds : []),
      seller.categoryId,
    ]);
    const rawSubcatRefs = toUniqueStrings([
      ...(Array.isArray(seller.subcategoryIds) ? seller.subcategoryIds : []),
      seller.subcategoryId,
    ]).filter((ref) => ref.toUpperCase() !== 'ALL');

    const assignAllSubcategories =
      Boolean(seller.assignAllSubcategories) ||
      String(seller.subcategorySlug || '').toLowerCase() === 'all';

    const rootRefQuery = buildRefQuery(rawRootRefs);
    const subRefQuery = buildRefQuery(rawSubcatRefs);

    const [matchedRootDocs, matchedSubDocs, categoryAssignedDocs] = await Promise.all([
      rootRefQuery
        ? Category.find(rootRefQuery)
            .select('name slug description image parent order isActive')
            .lean()
        : Promise.resolve([]),
      subRefQuery
        ? Category.find(subRefQuery)
            .select('name slug description image parent order isActive')
            .lean()
        : Promise.resolve([]),
      Category.find({
        isActive: { $ne: false },
        $or: [
          { 'assignedSellers.sellerId': { $in: idVariants } },
          { 'assignedSellers.storeId': { $in: idVariants } },
        ],
      })
        .select('name slug description image parent order isActive')
        .lean(),
    ]);

    const rootMap = new Map<string, any>();
    const subcatMap = new Map<string, any>();
    const missingParentIds = new Set<string>();

    const registerCategoryDoc = (doc: any) => {
      if (!doc) return;
      const id = String(doc._id);
      if (doc.parent) {
        subcatMap.set(id, doc);
        const parentId = String(doc.parent);
        if (!rootMap.has(parentId)) missingParentIds.add(parentId);
      } else {
        rootMap.set(id, doc);
      }
    };

    for (const doc of matchedRootDocs) registerCategoryDoc(doc);
    for (const doc of matchedSubDocs) registerCategoryDoc(doc);
    for (const doc of categoryAssignedDocs) registerCategoryDoc(doc);

    // Fetch any parent root categories referenced by matched subcategories
    const unresolvedParents = Array.from(missingParentIds).filter(
      (pid) => !rootMap.has(pid) && mongoose.Types.ObjectId.isValid(pid),
    );
    if (unresolvedParents.length > 0) {
      const parentDocs = await Category.find({
        _id: { $in: unresolvedParents.map((id) => new mongoose.Types.ObjectId(id)) },
        isActive: { $ne: false },
      })
        .select('name slug description image parent order isActive')
        .lean();
      for (const p of parentDocs) registerCategoryDoc(p);
    }

    // When assignAllSubcategories is enabled, dynamically include all active subcategories under the seller's root categories
    if (assignAllSubcategories && rootMap.size > 0) {
      const rootObjectIds = Array.from(rootMap.values()).map((c) => c._id);
      const allChildren = await Category.find({
        parent: { $in: rootObjectIds },
        isActive: { $ne: false },
      })
        .select('name slug description image parent order isActive')
        .lean();
      for (const child of allChildren) registerCategoryDoc(child);
    }

    // Optional query filters (?category=..., ?subcategory=..., ?search=..., ?inStockOnly=true, ?sort=...)
    const categoryFilterParam = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const subcategoryFilterParam =
      typeof (req.query.subcategory || req.query.subcategoryId) === 'string'
        ? String(req.query.subcategory || req.query.subcategoryId).trim()
        : '';
    const searchParam = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const inStockOnly = req.query.inStockOnly === 'true';
    const sortParam = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'newest';

    let filteredRootDocs = sortCategoryDocs(Array.from(rootMap.values()));
    if (categoryFilterParam) {
      const needle = categoryFilterParam.toLowerCase();
      filteredRootDocs = filteredRootDocs.filter(
        (cat) => String(cat._id) === categoryFilterParam || String(cat.slug || '').toLowerCase() === needle,
      );
    }
    const allowedRootIds = new Set(filteredRootDocs.map((c) => String(c._id)));

    let filteredSubDocs = sortCategoryDocs(Array.from(subcatMap.values())).filter((sub) =>
      sub.parent ? allowedRootIds.has(String(sub.parent)) : false,
    );
    if (subcategoryFilterParam) {
      const needle = subcategoryFilterParam.toLowerCase();
      filteredSubDocs = filteredSubDocs.filter(
        (sub) => String(sub._id) === subcategoryFilterParam || String(sub.slug || '').toLowerCase() === needle,
      );
    }

    const activeRootObjIds = filteredRootDocs.map((c) => c._id);
    const activeSubObjIds = filteredSubDocs.map((s) => s._id);
    const activeSubStrIds = filteredSubDocs.map((s) => String(s._id));

    // 2. Fetch active, published products connected to these categories / subcategories / seller
    const scopeOrClauses: Record<string, unknown>[] = [];
    if (activeSubObjIds.length > 0) {
      scopeOrClauses.push(
        { subcategory: { $in: activeSubObjIds } },
        { subcategoryId: { $in: activeSubStrIds } },
      );
    }
    if (assignAllSubcategories && activeRootObjIds.length > 0 && !subcategoryFilterParam) {
      scopeOrClauses.push({
        $and: [
          { category: { $in: activeRootObjIds } },
          { subcategory: null },
          {
            $or: [
              { subcategoryId: { $exists: false } },
              { subcategoryId: null },
              { subcategoryId: '' },
            ],
          },
        ],
      });
    }
    if (!categoryFilterParam && !subcategoryFilterParam && idVariants.length > 0) {
      scopeOrClauses.push(
        { sellerId: { $in: idVariants } },
        { storeId: { $in: idVariants } },
      );
    }

    const sortMap: Record<string, Record<string, 1 | -1>> = {
      newest: { createdAt: -1 },
      price_asc: { 'pricing.sellingPrice': 1 },
      price_desc: { 'pricing.sellingPrice': -1 },
      name_asc: { name: 1 },
    };
    const sortSpec = sortMap[sortParam] ?? { createdAt: -1 };

    let rawProducts: any[] = [];
    if (scopeOrClauses.length > 0) {
      const andClauses: Record<string, unknown>[] = [
        { status: 'active', isPublished: true },
        { $or: scopeOrClauses },
      ];
      if (inStockOnly) {
        andClauses.push({ stock: { $gt: 0 } });
      }
      if (searchParam) {
        const reg = new RegExp(escapeRegex(searchParam), 'i');
        andClauses.push({
          $or: [
            { name: reg },
            { sku: reg },
            { brand: reg },
            { shortDescription: reg },
          ],
        });
      }

      rawProducts = await Product.find(andClauses.length === 1 ? andClauses[0] : { $and: andClauses })
        .select('-priceHistory -pricing.inwardPrice')
        .populate('category', 'name slug description image order')
        .populate('subcategory', 'name slug description image order parent')
        .sort(sortSpec)
        .lean();
    }

    // 3. Group products by category -> subcategory
    const productsBySubcatId = new Map<string, any[]>();
    const directProductsByRootId = new Map<string, any[]>();
    const extraRootDocs = new Map<string, any>(filteredRootDocs.map((c) => [String(c._id), c]));
    const extraSubDocs = new Map<string, any>(filteredSubDocs.map((s) => [String(s._id), s]));

    for (const prod of rawProducts) {
      const pub = serializePublicProduct(prod);
      const catDoc = prod.category && typeof prod.category === 'object' ? prod.category : null;
      const subDoc = prod.subcategory && typeof prod.subcategory === 'object' ? prod.subcategory : null;

      const resolvedCatId = pub.categoryId || (catDoc?._id ? String(catDoc._id) : '');
      const resolvedSubId = pub.subcategoryId || (subDoc?._id ? String(subDoc._id) : '');

      if (catDoc && resolvedCatId && !extraRootDocs.has(resolvedCatId) && !categoryFilterParam && !subcategoryFilterParam) {
        extraRootDocs.set(resolvedCatId, catDoc);
      }
      if (subDoc && resolvedSubId && !extraSubDocs.has(resolvedSubId) && !categoryFilterParam && !subcategoryFilterParam) {
        extraSubDocs.set(resolvedSubId, subDoc);
      }

      const rootRef = resolvedCatId ? extraRootDocs.get(resolvedCatId) : undefined;
      const subRef = resolvedSubId ? extraSubDocs.get(resolvedSubId) : undefined;

      pub.categoryName = pub.categoryName || rootRef?.name || '';
      pub.subcategoryName = pub.subcategoryName || subRef?.name || undefined;
      pub.sellerId = pub.sellerId || effectiveStoreId;
      pub.storeId = pub.storeId || effectiveStoreId;
      pub.sellerName = pub.sellerName || seller.name;
      pub.storeName = pub.storeName || seller.name;

      if (resolvedSubId && extraSubDocs.has(resolvedSubId)) {
        const list = productsBySubcatId.get(resolvedSubId) || [];
        list.push(pub);
        productsBySubcatId.set(resolvedSubId, list);
      } else if (resolvedCatId && extraRootDocs.has(resolvedCatId)) {
        const list = directProductsByRootId.get(resolvedCatId) || [];
        list.push(pub);
        directProductsByRootId.set(resolvedCatId, list);
      }
    }

    const finalRoots = sortCategoryDocs(Array.from(extraRootDocs.values()));
    const finalSubs = sortCategoryDocs(Array.from(extraSubDocs.values()));

    const subsByParentId = new Map<string, any[]>();
    for (const sub of finalSubs) {
      const parentId = sub.parent ? String(sub.parent) : '';
      if (!parentId) continue;
      const list = subsByParentId.get(parentId) || [];
      list.push(sub);
      subsByParentId.set(parentId, list);
    }

    let totalSubcategories = 0;
    let totalProducts = 0;

    const categoriesTree = finalRoots.map((root) => {
      const rootId = String(root._id);
      const childSubs = subsByParentId.get(rootId) || [];
      const directProducts = directProductsByRootId.get(rootId) || [];

      const subcategoryEntries = childSubs.map((sub) => {
        const subId = String(sub._id);
        const subProducts = productsBySubcatId.get(subId) || [];
        totalProducts += subProducts.length;
        return {
          ...formatCategorySummary(sub),
          parentId: rootId,
          productCount: subProducts.length,
          products: subProducts,
        };
      });

      totalSubcategories += subcategoryEntries.length;
      totalProducts += directProducts.length;

      const categoryProductCount =
        subcategoryEntries.reduce((sum, sc) => sum + sc.productCount, 0) + directProducts.length;

      return {
        ...formatCategorySummary(root),
        parentId: null,
        subcategoryCount: subcategoryEntries.length,
        productCount: categoryProductCount,
        subcategories: subcategoryEntries,
        ...(directProducts.length > 0 ? { directProducts } : {}),
      };
    });

    const rawAddr = seller.address || {};
    const fallbackFormatted = [
      rawAddr.line1,
      rawAddr.line2,
      rawAddr.city,
      rawAddr.state,
      rawAddr.pincode,
      rawAddr.country,
    ]
      .filter(Boolean)
      .join(', ');

    const sellerAddress = {
      line1: rawAddr.line1 || '',
      line2: rawAddr.line2 || '',
      city: rawAddr.city || '',
      state: rawAddr.state || '',
      pincode: rawAddr.pincode || '',
      country: rawAddr.country || 'India',
      formattedAddress: seller.location?.formattedAddress || fallbackFormatted,
    };

    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    res.json({
      success: true,
      data: {
        seller: {
          id: String(seller._id),
          sellerId: effectiveStoreId,
          storeId: effectiveStoreId,
          name: seller.name,
          sellerName: seller.name,
          ownerName: seller.ownerName,
          typeOfSeller: seller.typeOfSeller || seller.typeOfStore || 'Standard',
          assignAllSubcategories,
          categoryIds: finalRoots.map((c) => String(c._id)),
          categoryNames: finalRoots.map((c) => String(c.name)),
          subcategoryIds: finalSubs.map((s) => String(s._id)),
          subcategoryNames: finalSubs.map((s) => String(s.name)),
          address: sellerAddress,
          location: seller.location || null,
          status: seller.status,
          isActive: seller.isActive,
        },
        summary: {
          totalCategories: categoriesTree.length,
          totalSubcategories,
          totalProducts,
        },
        categories: categoriesTree,
      },
    });
  } catch (err) {
    next(err);
  }
}
