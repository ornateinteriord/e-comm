import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';

const state = {
  commission_tbl: [] as any[],
  customers: [] as any[],
  wallettransactions: [] as any[],
};

vi.mock('mongoose', async (importOriginal) => {
  const actual = await importOriginal<typeof import('mongoose')>();
  const mockDb = (dbName: string) => ({
    collection: (collName: string) => {
      if (dbName === 'e-cash' && collName === 'commission_tbl') {
        return {
          find: (query: any) => ({
            toArray: async () => {
              const orClauses = query.$or || [];
              return state.commission_tbl.filter((doc) => {
                if (query.status && doc.status !== query.status) return false;
                if (orClauses.length === 0) return true;
                return orClauses.some((clause: any) => {
                  if (clause.userId?.$in) return clause.userId.$in.includes(doc.userId);
                  if (clause.beneficiary_id?.$in) return clause.beneficiary_id.$in.includes(doc.beneficiary_id);
                  return false;
                });
              });
            },
          }),
        };
      }
      if (dbName === 'ornate_auth' && collName === 'customers') {
        return {
          findOneAndUpdate: async (query: any, update: any) => {
            const cust = state.customers.find((c) => String(c._id) === String(query._id));
            if (!cust) return null;
            if (update.$inc) {
              cust.walletBalance = Number(cust.walletBalance || 0) + Number(update.$inc.walletBalance || 0);
            }
            return { ...cust };
          },
        };
      }
      return { find: () => ({ toArray: async () => [] }) };
    },
  });

  return {
    ...actual,
    default: {
      ...actual.default,
      Types: actual.Types,
      connection: {
        getClient: () => ({ db: (name: string) => mockDb(name) }),
        useDb: (name: string) => ({ db: mockDb(name) }),
      },
    },
  };
});

vi.mock('../src/models/customer.model.js', () => ({
  Customer: {
    findOne: vi.fn(),
    findById: vi.fn(),
    findByIdAndUpdate: vi.fn(),
  },
}));

vi.mock('../src/models/wallet-transaction.model.js', () => ({
  WalletTransaction: {
    findOne: vi.fn(async (query: any) => {
      const orClauses = query.$or || [];
      return (
        state.wallettransactions.find((t) =>
          orClauses.some((c: any) => {
            if (c.transactionId) return t.transactionId === c.transactionId;
            if (c['metadata.commissionId']) return t.metadata?.commissionId === c['metadata.commissionId'];
            return false;
          }),
        ) || null
      );
    }),
    create: vi.fn(async (doc: any) => {
      state.wallettransactions.push(doc);
      return doc;
    }),
    aggregate: vi.fn(),
    updateMany: vi.fn(),
  },
}));

import { syncCustomerCommissions } from '../src/controllers/wallet.controller.js';

describe('Auth Service: syncCustomerCommissions self-commission & vendor guards', () => {
  beforeEach(() => {
    state.commission_tbl = [];
    state.customers = [];
    state.wallettransactions = [];
  });

  it('skips self-source commissions and vendor COMMISSION_MARGIN records while preserving valid customer & legacy MLM syncs', async () => {
    const custId = new mongoose.Types.ObjectId();
    const customer = {
      _id: custId,
      userId: String(custId),
      customerId: '652010',
      customer_id: '652010',
      mobileNumber: '9999911111',
      phone: '9999911111',
      username: '9999911111',
      email: 'taxih34934@boffweb.com',
      walletBalance: 0,
    };
    state.customers.push(customer);

    state.commission_tbl.push(
      // 1. Self-source commission -> MUST BE SKIPPED
      {
        commission_id: 'COM-SELF-1',
        userId: '652010',
        beneficiary_id: '652010',
        beneficiary_type: 'CUSTOMER',
        account_type_id: 'COMMISSION_MARGIN',
        source_id: '+919999911111',
        source_name: 'Customer2',
        transaction_id: 'ORD-SELF-1',
        commission_amount: 150,
        commission_rate: 5,
        level: 1,
        status: 'CREDITED',
      },
      // 2. Vendor-targeted COMMISSION_MARGIN sharing phone -> MUST BE SKIPPED
      {
        commission_id: 'COM-VENDOR-1',
        userId: '9999911111',
        beneficiary_id: '9999911111',
        beneficiary_type: 'MEMBER',
        account_type_id: 'COMMISSION_MARGIN',
        source_id: '8888888888',
        source_name: 'Downline',
        transaction_id: 'ORD-VENDOR-1',
        commission_amount: 100,
        commission_rate: 5,
        level: 0,
        status: 'CREDITED',
      },
      // 3. Valid customer referral commission -> MUST SYNC
      {
        commission_id: 'COM-VALID-CUST',
        userId: '652010',
        beneficiary_id: '652010',
        beneficiary_type: 'CUSTOMER',
        account_type_id: 'COMMISSION_MARGIN',
        source_id: '8888888888',
        source_name: 'Downline',
        transaction_id: 'ORD-VALID-1',
        commission_amount: 50,
        commission_rate: 5,
        level: 1,
        status: 'CREDITED',
      },
      // 4. Legacy MLM_LEVEL_INCOME (beneficiary_type: 'MEMBER', non-self source) -> MUST STILL SYNC
      {
        commission_id: 'COM-LEGACY-MLM',
        userId: '652010',
        beneficiary_id: '652010',
        beneficiary_type: 'MEMBER',
        account_type_id: 'MLM_LEVEL_INCOME',
        source_id: '7777777777',
        source_name: 'Legacy Downline',
        transaction_id: 'T-L-123',
        commission_amount: 25,
        commission_rate: 5,
        level: 1,
        status: 'CREDITED',
      },
    );

    const creditedPaise = await syncCustomerCommissions(customer);
    expect(creditedPaise).toBe(7500); // ₹50 + ₹25 = ₹75
    expect(customer.walletBalance).toBe(7500);
    expect(state.wallettransactions).toHaveLength(2);
    expect(state.wallettransactions.map((t) => t.metadata.commissionId)).toEqual([
      'COM-VALID-CUST',
      'COM-LEGACY-MLM',
    ]);
  });
});
