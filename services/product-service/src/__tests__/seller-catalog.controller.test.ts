import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import type { Request, Response, NextFunction } from 'express';
import { getPublicSellerCatalog } from '../controllers/seller-catalog.controller.js';
import { Category } from '../models/category.model.js';
import { Product } from '../models/product.model.js';

function createMockRes() {
  const headers: Record<string, string> = {};
  const res: Partial<Response> & {
    statusCode: number;
    body: any;
    headers: Record<string, string>;
  } = {
    statusCode: 200,
    body: undefined,
    headers,
    setHeader: vi.fn((key: string, value: string) => {
      headers[key] = value;
      return res as Response;
    }),
    status: vi.fn((code: number) => {
      res.statusCode = code;
      return res as Response;
    }),
    json: vi.fn((payload: any) => {
      res.body = payload;
      return res as Response;
    }),
  };
  return res;
}

function makeChainableFind<T>(result: T[]) {
  const chain: any = {
    select: vi.fn(() => chain),
    populate: vi.fn(() => chain),
    sort: vi.fn(() => chain),
    lean: vi.fn(async () => result),
  };
  return chain;
}

describe('getPublicSellerCatalog', () => {
  const furnitureId = new mongoose.Types.ObjectId();
  const chairsId = new mongoose.Types.ObjectId();
  const sofasId = new mongoose.Types.ObjectId();

  const livingSubId = new mongoose.Types.ObjectId();
  const diningSubId = new mongoose.Types.ObjectId();
  const officeChairSubId = new mongoose.Types.ObjectId();
  const reclinerSofaSubId = new mongoose.Types.ObjectId();

  const sellerDoc = {
    _id: new mongoose.Types.ObjectId(),
    sellerId: 'SLR00003',
    storeId: 'SLR00003',
    name: 'Ornate Interior Decor',
    ownerName: 'Nagaraj S',
    typeOfSeller: 'Wholesale (Mega Distribution Point)',
    email: 'secret@example.com',
    mobileNumber: '9845044424',
    passwordHash: '$2a$12$secret',
    categoryId: furnitureId.toString(),
    categoryIds: [furnitureId.toString(), chairsId.toString(), sofasId.toString()],
    subcategoryIds: [livingSubId.toString(), officeChairSubId.toString()],
    assignAllSubcategories: true,
    address: {
      line1: 'MG Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560001',
      country: 'India',
    },
    location: { lat: 12.9693, lng: 77.5372 },
    status: 'active',
    isActive: true,
  };

  const rootCategories = [
    { _id: furnitureId, name: 'Furnitures', slug: 'furnitures', order: 1, parent: null, isActive: true },
    { _id: chairsId, name: 'Chairs', slug: 'chairs', order: 2, parent: null, isActive: true },
    { _id: sofasId, name: 'Sofas', slug: 'sofas', order: 3, parent: null, isActive: true },
  ];

  const allSubcategories = [
    { _id: livingSubId, name: 'Living Room Furniture', slug: 'living-room-furniture', order: 1, parent: furnitureId, isActive: true },
    { _id: diningSubId, name: 'Dining Tables', slug: 'dining-tables', order: 2, parent: furnitureId, isActive: true },
    { _id: officeChairSubId, name: 'Office Chairs', slug: 'office-chairs', order: 1, parent: chairsId, isActive: true },
    { _id: reclinerSofaSubId, name: 'Recliner Sofas', slug: 'recliner-sofas', order: 1, parent: sofasId, isActive: true },
  ];

  const sampleProducts = [
    {
      _id: new mongoose.Types.ObjectId(),
      name: 'Nordic Ash Sofa',
      slug: 'nordic-ash-sofa-frn-001',
      sku: 'FRN-001',
      brand: 'Ornate',
      shortDescription: '3-seater sofa',
      category: furnitureId,
      subcategory: livingSubId,
      subcategoryId: livingSubId.toString(),
      images: [{ id: 'img1', url: 'https://example.com/sofa.jpg', order: 0 }],
      pricing: { mrp: 5000000, sellingPrice: 3800000, inwardPrice: 2500000, dealPrice: null, deal: null },
      stock: 10,
      assignedStock: 10,
      unassignedStock: 0,
      assignmentStatus: 'assigned',
      status: 'active',
      isPublished: true,
      attributes: [{ key: 'material', value: 'Solid Wood' }],
      variants: [],
      sellerId: 'SLR00003',
      sellerName: 'Ornate Interior Decor',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    },
    {
      _id: new mongoose.Types.ObjectId(),
      name: 'Ergo Mesh Office Chair',
      slug: 'ergo-mesh-chair-chr-001',
      sku: 'CHR-001',
      brand: 'Ornate',
      shortDescription: 'Breathable lumbar chair',
      category: chairsId,
      subcategory: officeChairSubId,
      subcategoryId: officeChairSubId.toString(),
      images: [],
      pricing: { mrp: 1500000, sellingPrice: 1100000, inwardPrice: 700000, dealPrice: null, deal: null },
      stock: 0,
      assignedStock: 0,
      unassignedStock: 0,
      assignmentStatus: 'assigned',
      status: 'active',
      isPublished: true,
      attributes: [],
      variants: [],
      sellerId: 'SLR00003',
      sellerName: 'Ornate Interior Decor',
      createdAt: new Date('2026-01-02T00:00:00Z'),
      updatedAt: new Date('2026-01-02T00:00:00Z'),
    },
    {
      _id: new mongoose.Types.ObjectId(),
      name: 'Luxe 2-Seater Recliner',
      slug: 'luxe-recliner-sof-001',
      sku: 'SOF-001',
      brand: 'Ornate',
      shortDescription: 'Motorized leatherette recliner',
      category: sofasId,
      subcategory: reclinerSofaSubId,
      subcategoryId: reclinerSofaSubId.toString(),
      images: [],
      pricing: { mrp: 7500000, sellingPrice: 5900000, inwardPrice: 4000000, dealPrice: null, deal: null },
      stock: 5,
      assignedStock: 5,
      unassignedStock: 0,
      assignmentStatus: 'assigned',
      status: 'active',
      isPublished: true,
      attributes: [],
      variants: [],
      sellerId: 'SLR00003',
      sellerName: 'Ornate Interior Decor',
      createdAt: new Date('2026-01-03T00:00:00Z'),
      updatedAt: new Date('2026-01-03T00:00:00Z'),
    },
  ];

  let storesFindOneMock: ReturnType<typeof vi.fn>;
  let sellersFindOneMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.restoreAllMocks();
    storesFindOneMock = vi.fn().mockResolvedValue(sellerDoc);
    sellersFindOneMock = vi.fn().mockResolvedValue(null);

    const mockClient = {
      db: vi.fn(() => ({
        collection: vi.fn((name: string) => ({
          findOne: name === 'stores' ? storesFindOneMock : sellersFindOneMock,
        })),
      })),
    };
    vi.spyOn(mongoose.connection as any, 'getClient').mockReturnValue(mockClient);
  });

  function mockCategoriesAndProducts(productsToReturn = sampleProducts) {
    vi.spyOn(Category, 'find').mockImplementation(((query: any) => {
      if (query?.parent?.$in) {
        return makeChainableFind(allSubcategories);
      }
      if (query?.$or?.some((c: any) => 'assignedSellers.sellerId' in c)) {
        return makeChainableFind([]);
      }
      const inIds = query?.$or?.find((c: any) => c._id?.$in)?._id?.$in?.map(String) || [];
      const inIdSet = new Set(inIds);
      const matched = [...rootCategories, ...allSubcategories].filter((doc) =>
        inIdSet.has(doc._id.toString()),
      );
      return makeChainableFind(matched);
    }) as any);

    vi.spyOn(Product, 'find').mockImplementation(((filter: any) => {
      let filtered = [...productsToReturn];
      const andList: any[] = filter?.$and || [filter];
      for (const clause of andList) {
        if (clause?.stock?.$gt === 0) {
          filtered = filtered.filter((p) => p.stock > 0);
        }
        if (clause?.$or?.some((o: any) => o.name instanceof RegExp)) {
          const reg = clause.$or.find((o: any) => o.name instanceof RegExp).name as RegExp;
          filtered = filtered.filter(
            (p) => reg.test(p.name) || reg.test(p.sku) || reg.test(p.brand || '') || reg.test(p.shortDescription || ''),
          );
        }
        const scopeOr = clause?.$or?.filter((o: any) => o.subcategory || o.subcategoryId);
        if (scopeOr && scopeOr.length > 0) {
          const allowedSubIds = new Set<string>();
          for (const entry of scopeOr) {
            for (const val of entry.subcategory?.$in || []) allowedSubIds.add(String(val));
            for (const val of entry.subcategoryId?.$in || []) allowedSubIds.add(String(val));
          }
          filtered = filtered.filter((p) => allowedSubIds.has(String(p.subcategoryId)));
        }
      }
      return makeChainableFind(filtered);
    }) as any);
  }

  it('returns categories, all subcategories, and grouped products for assignAllSubcategories seller without exposing secrets', async () => {
    mockCategoriesAndProducts();

    const req = { params: { storeId: 'SLR00003' }, query: {} } as unknown as Request;
    const res = createMockRes();
    const next = vi.fn() as NextFunction;

    await getPublicSellerCatalog(req, res as Response, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.seller.sellerId).toBe('SLR00003');
    expect(res.body.data.seller.passwordHash).toBeUndefined();
    expect(res.body.data.seller.email).toBeUndefined();
    expect(res.body.data.seller.mobileNumber).toBeUndefined();

    expect(res.body.data.summary).toEqual({
      totalCategories: 3,
      totalSubcategories: 4,
      totalProducts: 3,
    });

    const categories = res.body.data.categories;
    expect(categories.map((c: any) => c.name)).toEqual(['Furnitures', 'Chairs', 'Sofas']);
    expect(categories[0].subcategories).toHaveLength(2);
    expect(categories[0].subcategories[0].products).toHaveLength(1);
    expect(categories[0].subcategories[0].products[0].name).toBe('Nordic Ash Sofa');
    expect(categories[0].subcategories[0].products[0].pricing.inwardPrice).toBeUndefined();
    expect(categories[0].subcategories[0].products[0].priceHistory).toBeUndefined();
    expect(categories[0].subcategories[1].products).toEqual([]);
  });

  it('only includes assigned subcategories when assignAllSubcategories is false', async () => {
    storesFindOneMock.mockResolvedValue({
      ...sellerDoc,
      assignAllSubcategories: false,
      subcategoryIds: [livingSubId.toString()],
    });
    mockCategoriesAndProducts();

    const req = { params: { storeId: 'SLR00003' }, query: {} } as unknown as Request;
    const res = createMockRes();
    const next = vi.fn() as NextFunction;

    await getPublicSellerCatalog(req, res as Response, next);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.summary.totalSubcategories).toBe(1);
    const furnitures = res.body.data.categories.find((c: any) => c.name === 'Furnitures');
    expect(furnitures.subcategories).toHaveLength(1);
    expect(furnitures.subcategories[0].name).toBe('Living Room Furniture');
  });

  it('supports category, inStockOnly, and search query filters', async () => {
    mockCategoriesAndProducts();

    const req = {
      params: { storeId: 'SLR00003' },
      query: { category: 'sofas', inStockOnly: 'true', search: 'Recliner' },
    } as unknown as Request;
    const res = createMockRes();
    const next = vi.fn() as NextFunction;

    await getPublicSellerCatalog(req, res as Response, next);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.summary).toEqual({
      totalCategories: 1,
      totalSubcategories: 1,
      totalProducts: 1,
    });
    expect(res.body.data.categories[0].name).toBe('Sofas');
    expect(res.body.data.categories[0].subcategories[0].products[0].sku).toBe('SOF-001');
  });

  it('returns 400 when storeId param is empty and 404 when seller does not exist', async () => {
    const reqEmpty = { params: { storeId: '' }, query: {} } as unknown as Request;
    const resEmpty = createMockRes();
    await getPublicSellerCatalog(reqEmpty, resEmpty as Response, vi.fn());
    expect(resEmpty.statusCode).toBe(400);

    storesFindOneMock.mockResolvedValue(null);
    const reqMissing = { params: { storeId: 'SLR99999' }, query: {} } as unknown as Request;
    const resMissing = createMockRes();
    await getPublicSellerCatalog(reqMissing, resMissing as Response, vi.fn());
    expect(resMissing.statusCode).toBe(404);
    expect(resMissing.body.error.code).toBe('SELLER_NOT_FOUND');
  });
});
