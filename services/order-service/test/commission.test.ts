import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';

// Minimal Mongo query matcher supporting $or, $ne, RegExp, ObjectId, dot-paths, and scalar equality
function getField(doc: any, path: string): any {
  return path.split('.').reduce((acc, part) => (acc == null ? undefined : acc[part]), doc);
}

function valuesEqual(a: any, b: any): boolean {
  if (a === b) return true;
  if (a instanceof mongoose.Types.ObjectId || b instanceof mongoose.Types.ObjectId) {
    return String(a) === String(b);
  }
  return false;
}

function matchesQuery(doc: any, query: Record<string, any>): boolean {
  if (!query || Object.keys(query).length === 0) return true;
  for (const [key, cond] of Object.entries(query)) {
    if (key === '$or') {
      if (!Array.isArray(cond) || !cond.some((sub) => matchesQuery(doc, sub))) return false;
      continue;
    }
    if (key === '$and') {
      if (!Array.isArray(cond) || !cond.every((sub) => matchesQuery(doc, sub))) return false;
      continue;
    }
    const val = getField(doc, key);
    if (cond instanceof RegExp) {
      if (typeof val !== 'string' || !cond.test(val)) return false;
      continue;
    }
    if (cond && typeof cond === 'object' && !(cond instanceof mongoose.Types.ObjectId) && !(cond instanceof Date)) {
      if ('$ne' in cond) {
        if (valuesEqual(val, cond.$ne)) return false;
        continue;
      }
      if ('$in' in cond) {
        if (!Array.isArray(cond.$in) || !cond.$in.some((item: any) => valuesEqual(val, item))) return false;
        continue;
      }
    }
    if (!valuesEqual(val, cond)) return false;
  }
  return true;
}

interface StoreState {
  customers: any[];
  vendor_tbl: any[];
  commission_tbl: any[];
  wallettransactions: any[];
  products: any[];
  orders: any[];
}

const state: StoreState = {
  customers: [],
  vendor_tbl: [],
  commission_tbl: [],
  wallettransactions: [],
  products: [],
  orders: [],
};

function makeCollection(name: keyof StoreState) {
  return {
    findOne: async (query: any) => state[name].find((d) => matchesQuery(d, query)) || null,
    find: (query: any) => ({
      sort: () => ({
        toArray: async () => state[name].filter((d) => matchesQuery(d, query)),
      }),
      toArray: async () => state[name].filter((d) => matchesQuery(d, query)),
    }),
    insertOne: async (doc: any) => {
      const inserted = { _id: new mongoose.Types.ObjectId(), ...doc };
      state[name].push(inserted);
      return { insertedId: inserted._id };
    },
    insertMany: async (docs: any[]) => {
      for (const doc of docs) {
        state[name].push({ _id: new mongoose.Types.ObjectId(), ...doc });
      }
      return { insertedCount: docs.length };
    },
    findOneAndUpdate: async (query: any, update: any) => {
      const doc = state[name].find((d) => matchesQuery(d, query));
      if (!doc) return null;
      if (update.$inc) {
        for (const [k, delta] of Object.entries(update.$inc)) {
          doc[k] = Number(doc[k] || 0) + Number(delta);
        }
      }
      if (update.$set) {
        Object.assign(doc, update.$set);
      }
      return { ...doc };
    },
    updateOne: async (query: any, update: any) => {
      const doc = state[name].find((d) => matchesQuery(d, query));
      if (!doc) return { matchedCount: 0, modifiedCount: 0 };
      if (update.$inc) {
        for (const [k, delta] of Object.entries(update.$inc)) {
          doc[k] = Number(doc[k] || 0) + Number(delta);
        }
      }
      if (update.$set) {
        Object.assign(doc, update.$set);
      }
      return { matchedCount: 1, modifiedCount: 1 };
    },
  };
}

vi.mock('mongoose', async (importOriginal) => {
  const actual = await importOriginal<typeof import('mongoose')>();
  const mockDb = (dbName: string) => ({
    collection: (collName: string) => {
      if (dbName === 'ornate_auth' && collName === 'customers') return makeCollection('customers');
      if (dbName === 'ornate_auth' && collName === 'wallettransactions') return makeCollection('wallettransactions');
      if (dbName === 'e-cash' && collName === 'vendor_tbl') return makeCollection('vendor_tbl');
      if (dbName === 'e-cash' && collName === 'commission_tbl') return makeCollection('commission_tbl');
      if (dbName === 'ornate_products' && collName === 'products') return makeCollection('products');
      return makeCollection('orders');
    },
  });

  return {
    ...actual,
    default: {
      ...actual.default,
      Types: actual.Types,
      connection: {
        getClient: () => ({
          db: (dbName: string) => mockDb(dbName),
        }),
        useDb: (dbName: string) => ({ db: mockDb(dbName) }),
      },
    },
  };
});

vi.mock('../src/models/order.model.js', () => ({
  Order: {
    findOneAndUpdate: vi.fn(async (query: any, update: any) => {
      const doc = state.orders.find((d) => matchesQuery(d, query));
      if (!doc) return null;
      if (update.$set) Object.assign(doc, update.$set);
      return doc;
    }),
    updateOne: vi.fn(async (query: any, update: any) => {
      const doc = state.orders.find((d) => matchesQuery(d, query));
      if (!doc) return { matchedCount: 0 };
      if (update.$set) Object.assign(doc, update.$set);
      return { matchedCount: 1 };
    }),
    findOne: vi.fn((query: any) => ({
      lean: async () => state.orders.find((d) => matchesQuery(d, query)) || null,
    })),
  },
}));

import {
  buildCustomerQuery,
  distributeOrderCommissions,
  findCustomerForOrder,
  traceReferralChain,
} from '../src/utils/commission.js';
import { adminGetCommissionOverviewTree } from '../src/controllers/commission-overview.controller.js';

describe('Commission Distribution & Self-Commission Prevention', () => {
  beforeEach(() => {
    state.customers = [];
    state.vendor_tbl = [];
    state.commission_tbl = [];
    state.wallettransactions = [];
    state.products = [];
    state.orders = [];
  });

  it('buildCustomerQuery excludes referralCode and avoids non-hex 12-char ObjectId casting', () => {
    const q = buildCustomerQuery('652009');
    const serialized = JSON.stringify(q);
    expect(serialized).not.toContain('referralCode');
    expect(serialized).toContain('customerId');
    expect(serialized).toContain('userId');

    const phone12 = buildCustomerQuery('919999911111');
    const hasObjectId = phone12.$or.some((c: any) => '_id' in c);
    expect(hasObjectId).toBe(false);
  });

  it('does NOT credit buyer 652010 (9999911111) when sponsor 652009 is missing from customers', async () => {
    const buyerId = new mongoose.Types.ObjectId('6ae9bd1457ce9a0201feeb3d');
    const prodId = new mongoose.Types.ObjectId();

    state.customers.push({
      _id: buyerId,
      userId: String(buyerId),
      customerId: '652010',
      customer_id: '652010',
      fullName: 'Customer2',
      email: 'taxih34934@boffweb.com',
      mobileNumber: '9999911111',
      phone: '9999911111',
      username: '9999911111',
      level: 8,
      token: 8,
      walletBalance: 0,
      referralCode: '652009',
      referralName: 'Abubakara Nadafa',
      referralType: 'customer',
      vendor_id: '9100000000',
      vendor_name: 'Vendor01',
    });

    state.vendor_tbl.push({
      _id: new mongoose.Types.ObjectId(),
      Member_id: '9100000000',
      member_id: '9100000000',
      member_code: '562010',
      Name: 'Vendor01',
      mobileno: '9100000000',
      level: 4,
      wallet_balance: 0,
      commission_balance: 0,
      introducer_hierarchy: [],
    });

    state.products.push({
      _id: prodId,
      sku: 'SKU-RING-1',
      name: 'Test Ring',
      pricing: { inwardPrice: 100000 }, // ₹1,000 inward
    });

    const order = {
      _id: new mongoose.Types.ObjectId(),
      orderNumber: 'ORD-TEST-652010-1',
      userId: String(buyerId),
      customerEmail: 'taxih34934@boffweb.com',
      customerName: 'Customer2',
      paymentStatus: 'paid',
      commissionProcessed: false,
      items: [
        {
          productId: String(prodId),
          sku: 'SKU-RING-1',
          name: 'Test Ring',
          quantity: 1,
          unitSellingPrice: 409900,
          unitApplicablePrice: 409900, // ₹4,099 -> margin ₹3,099
        },
      ],
    };
    state.orders.push(order);

    const summary = await distributeOrderCommissions(order);
    expect(summary).not.toBeNull();

    // Buyer 652010 MUST NOT receive wallet credit or wallet transaction
    expect(state.customers[0].walletBalance).toBe(0);
    expect(state.wallettransactions).toHaveLength(0);

    // Vendor01 (9100000000) receives its 5% vendor bonus (₹154.95)
    expect(state.vendor_tbl[0].wallet_balance).toBeCloseTo(154.95, 2);
    expect(state.vendor_tbl[0].commission_balance).toBeCloseTo(154.95, 2);

    // No commission_tbl record names 652010 or 9999911111 as beneficiary
    for (const c of state.commission_tbl) {
      expect(c.beneficiary_id).not.toBe('652010');
      expect(c.beneficiary_id).not.toBe('9999911111');
    }
  });

  it('blocks direct self-referral and buyer-matching vendor commissions', async () => {
    const buyerId = new mongoose.Types.ObjectId();
    const prodId = new mongoose.Types.ObjectId();

    state.customers.push({
      _id: buyerId,
      userId: String(buyerId),
      customerId: '652020',
      fullName: 'Self Buyer',
      email: 'self@example.com',
      mobileNumber: '9888811111',
      level: 2,
      walletBalance: 0,
      referralCode: '652020',
      referralType: 'customer',
      vendor_id: 'VND-SELF',
      vendor_name: 'Self Vendor',
    });

    state.vendor_tbl.push({
      _id: new mongoose.Types.ObjectId(),
      Member_id: 'VND-SELF',
      member_code: 'VND-SELF',
      Name: 'Self Vendor',
      mobileno: '+919888811111', // same phone as buyer
      wallet_balance: 0,
      commission_balance: 0,
    });

    state.products.push({
      _id: prodId,
      sku: 'SKU-SELF',
      name: 'Bracelet',
      pricing: { inwardPrice: 100000 },
    });

    const order = {
      _id: new mongoose.Types.ObjectId(),
      orderNumber: 'ORD-SELF-BLOCK',
      userId: String(buyerId),
      customerEmail: 'self@example.com',
      customerName: 'Self Buyer',
      paymentStatus: 'paid',
      commissionProcessed: false,
      items: [
        {
          productId: String(prodId),
          sku: 'SKU-SELF',
          name: 'Bracelet',
          quantity: 1,
          unitSellingPrice: 200000,
          unitApplicablePrice: 200000,
        },
      ],
    };
    state.orders.push(order);

    const summary = await distributeOrderCommissions(order);
    expect(summary?.totalCommissionsDistributed).toBe(0);
    expect(state.commission_tbl).toHaveLength(0);
    expect(state.customers[0].walletBalance).toBe(0);
    expect(state.vendor_tbl[0].wallet_balance).toBe(0);
    expect(state.wallettransactions).toHaveLength(0);
    expect(summary?.skipped?.length).toBe(2);
  });

  it('prevents circular upline loops back to buyer via phone/alternate identifiers', async () => {
    const buyerId = new mongoose.Types.ObjectId();
    const sponsorId = new mongoose.Types.ObjectId();
    const prodId = new mongoose.Types.ObjectId();

    const buyer = {
      _id: buyerId,
      userId: String(buyerId),
      customerId: '652010',
      fullName: 'Customer2',
      email: 'taxih34934@boffweb.com',
      mobileNumber: '9999911111',
      level: 2,
      walletBalance: 0,
      referralCode: '652011',
      referralType: 'customer',
    };

    const sponsor = {
      _id: sponsorId,
      userId: String(sponsorId),
      customerId: '652011',
      fullName: 'Sponsor Bob',
      email: 'bob@example.com',
      mobileNumber: '9777711111',
      level: 1,
      walletBalance: 0,
      // Circular reference pointing back to buyer using +91 mobile variant!
      referralCode: '+919999911111',
      referralType: 'customer',
    };

    state.customers.push(buyer, sponsor);
    state.products.push({ _id: prodId, sku: 'SKU-CIRC', pricing: { inwardPrice: 50000 } });

    const order = {
      _id: new mongoose.Types.ObjectId(),
      orderNumber: 'ORD-CIRC-1',
      userId: String(buyerId),
      customerEmail: 'taxih34934@boffweb.com',
      customerName: 'Customer2',
      paymentStatus: 'paid',
      commissionProcessed: false,
      items: [
        {
          productId: String(prodId),
          sku: 'SKU-CIRC',
          name: 'Chain',
          quantity: 1,
          unitSellingPrice: 150000,
          unitApplicablePrice: 150000,
        },
      ],
    };
    state.orders.push(order);

    const mockAuthDb = { collection: (name: string) => makeCollection(name as keyof StoreState) };
    const mockEcashDb = { collection: (name: string) => makeCollection(name as keyof StoreState) };

    const upline = await traceReferralChain(buyer, mockAuthDb, mockEcashDb, '652011');
    expect(upline.some((m) => m.id === '652010' || m.id === '9999911111')).toBe(false);

    await distributeOrderCommissions(order);
    expect(buyer.walletBalance).toBe(0);
    // Sponsor Bob gets Level 1 (5% of ₹1,000 = ₹50)
    expect(sponsor.walletBalance).toBe(5000);
    expect(state.wallettransactions).toHaveLength(1);
    expect(state.wallettransactions[0].customerId).toBe('652011');
  });

  it('does not double-match direct sponsor 652010 at Level 2 when downline 652013 orders', async () => {
    const id10 = new mongoose.Types.ObjectId();
    const id13 = new mongoose.Types.ObjectId();
    const prodId = new mongoose.Types.ObjectId();

    const cust10 = {
      _id: id10,
      userId: String(id10),
      customerId: '652010',
      fullName: 'Customer2',
      email: 'taxih34934@boffweb.com',
      mobileNumber: '9999911111',
      level: 2, // Matches Level 2, so the old bug would have paid 652010 twice!
      walletBalance: 0,
      referralCode: '652009', // Missing sponsor
      referralType: 'customer',
      vendor_id: '9100000000',
    };
    const cust13 = {
      _id: id13,
      userId: String(id13),
      customerId: '652013',
      fullName: 'Downline User',
      email: 'downline@example.com',
      mobileNumber: '8888888888',
      level: 0,
      walletBalance: 0,
      referralCode: '652010',
      referralType: 'customer',
      vendor_id: '9100000000',
    };

    state.customers.push(cust10, cust13);
    state.vendor_tbl.push({
      _id: new mongoose.Types.ObjectId(),
      Member_id: '9100000000',
      Name: 'Vendor01',
      wallet_balance: 0,
      commission_balance: 0,
    });
    state.products.push({ _id: prodId, sku: 'SKU-DOWN', pricing: { inwardPrice: 100000 } });

    const order = {
      _id: new mongoose.Types.ObjectId(),
      orderNumber: 'ORD-DOWN-652013',
      userId: String(id13),
      customerEmail: 'downline@example.com',
      customerName: 'Downline User',
      paymentStatus: 'paid',
      commissionProcessed: false,
      items: [
        {
          productId: String(prodId),
          sku: 'SKU-DOWN',
          name: 'Earring',
          quantity: 1,
          unitSellingPrice: 200000,
          unitApplicablePrice: 200000, // margin = ₹1,000
        },
      ],
    };
    state.orders.push(order);

    const summary = await distributeOrderCommissions(order);
    const l2Entries = summary?.breakdown.filter((b) => b.level === 2) || [];
    expect(l2Entries).toHaveLength(0);
    // 652010 earns only Level 1 (5% of ₹1,000 = ₹50 = 5000 paise)
    expect(cust10.walletBalance).toBe(5000);
    expect(cust13.walletBalance).toBe(0);
  });

  it('findCustomerForOrder prioritizes userId over email and never matches referralCode', async () => {
    const idA = new mongoose.Types.ObjectId();
    state.customers.push({
      _id: idA,
      customerId: '652010',
      email: 'cust@example.com',
      referralCode: '652009',
    });

    const mockAuthDb = { collection: (name: string) => makeCollection(name as keyof StoreState) };
    const foundMissing = await findCustomerForOrder({ userId: '652009', customerEmail: '' }, mockAuthDb);
    expect(foundMissing).toBeNull();

    const foundById = await findCustomerForOrder({ userId: String(idA), customerEmail: 'other@example.com' }, mockAuthDb);
    expect(foundById?.customerId).toBe('652010');
  });

  it('adminGetCommissionOverviewTree does not attach buyer phone/level to missing sponsor 652009', async () => {
    const buyerId = new mongoose.Types.ObjectId('6ae9bd1457ce9a0201feeb3d');
    const orderId = new mongoose.Types.ObjectId();
    const prodId = new mongoose.Types.ObjectId();

    state.customers.push({
      _id: buyerId,
      userId: String(buyerId),
      customerId: '652010',
      fullName: 'Customer2',
      email: 'taxih34934@boffweb.com',
      mobileNumber: '9999911111',
      level: 8,
      referralCode: '652009',
      referralName: 'Abubakara Nadafa',
      referralType: 'customer',
      vendor_id: '9100000000',
      vendor_name: 'Vendor01',
    });

    state.vendor_tbl.push({
      _id: new mongoose.Types.ObjectId(),
      Member_id: '9100000000',
      member_code: '562010',
      Name: 'Vendor01',
      mobileno: '9100000000',
      level: 4,
    });

    state.products.push({
      _id: prodId,
      sku: 'SKU-1',
      name: 'Product',
      pricing: { inwardPrice: 100000 },
    });

    state.orders.push({
      _id: orderId,
      orderNumber: 'ORD-TREE-652010',
      userId: String(buyerId),
      customerEmail: 'taxih34934@boffweb.com',
      customerName: 'Customer2',
      paymentStatus: 'paid',
      fulfilmentStatus: 'confirmed',
      commissionProcessed: true,
      commissionMargin: 3099,
      pricing: { grandTotal: 409900, subtotal: 409900 },
      items: [
        {
          productId: String(prodId),
          sku: 'SKU-1',
          name: 'Product',
          quantity: 1,
          unitSellingPrice: 409900,
          unitApplicablePrice: 409900,
        },
      ],
    });

    state.commission_tbl.push({
      commission_id: 'COM-1',
      userId: '652009',
      beneficiary_id: '652009',
      beneficiary_name: 'Abubakara Nadafa',
      beneficiary_type: 'CUSTOMER',
      transaction_id: 'ORD-TREE-652010',
      level: 1,
      commission_rate: 5,
      commission_amount: 154.95,
    });

    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    const next = vi.fn();

    await adminGetCommissionOverviewTree(
      { params: { id: 'ORD-TREE-652010' } } as any,
      { json, status } as any,
      next,
    );

    expect(next).not.toHaveBeenCalled();
    const payload = json.mock.calls[0][0].data;
    const level1Node = payload.nodes.find((n: any) => n.level === 1);
    expect(level1Node).toBeDefined();
    expect(level1Node.beneficiaryId).toBe('652009');
    expect(level1Node.mobileNumber).toBeUndefined();
    expect(level1Node.email).toBeUndefined();
    expect(level1Node.userLevel).toBeNull();
  });
});
