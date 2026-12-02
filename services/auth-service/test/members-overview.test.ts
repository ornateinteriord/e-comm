import { describe, it, expect } from 'vitest';
import { traceSignupRewardChain } from '../src/controllers/members-overview.controller.js';

describe('Auth Service: traceSignupRewardChain (Members Overview)', () => {
  it('traces customer upline chain first and hands off remaining budget to vendor hierarchy', async () => {
    const custA = {
      _id: 'cust-a',
      customerId: '652010',
      name: 'Alice',
      referralCode: 'VND-100',
      referralType: 'vendor',
      vendor_id: 'VND-100',
      level: 2,
      token: 2,
    };
    const custB = {
      _id: 'cust-b',
      customerId: '652011',
      name: 'Bob',
      referralCode: '652010',
      referralType: 'customer',
      vendor_id: 'VND-100',
      level: 1,
      token: 1,
    };
    const newMember = {
      _id: 'cust-c',
      customerId: '652012',
      name: 'Charlie',
      referralCode: '652011',
      referralType: 'customer',
      vendor_id: 'VND-100',
      level: 0,
      token: 0,
    };

    const customerByKey = new Map<string, any>([
      ['cust-a', custA],
      ['652010', custA],
      ['cust-b', custB],
      ['652011', custB],
      ['cust-c', newMember],
      ['652012', newMember],
    ]);

    const vendors = new Map<string, any>([
      ['vnd-100', { _id: 'v1', member_code: 'VND-100', Name: 'Prime Vendor', introducer_hierarchy: ['VND-200'], tokens: 12 }],
      ['vnd-200', { _id: 'v2', member_code: 'VND-200', Name: 'Master Vendor', tokens: 30 }],
    ]);

    const res = await traceSignupRewardChain({
      member: newMember,
      customerByKey,
      resolveVendor: async (code) => vendors.get(code.toLowerCase()) || null,
      maxCap: 20,
    });

    expect(res.customerStepsRaw.map((s) => s.doc.customerId)).toEqual(['652011', '652010']);
    expect(res.customerStepsRaw[0].relation).toBe('Direct Referrer');
    expect(res.customerStepsRaw[1].relation).toBe('Upline Member (Hop 2)');

    expect(res.vendorStepsRaw.map((s) => s.code)).toEqual(['VND-100', 'VND-200']);
    expect(res.vendorStepsRaw[0].relation).toBe('Attributed Vendor');
    expect(res.vendorStepsRaw[1].relation).toBe('Upline Vendor (Tier 2)');
    expect(res.totalTokensDistributed).toBe(4);
    expect(res.cappedAtMax).toBe(false);
  });

  it('enforces the 20-token maximum cap and records capped upstream nodes', async () => {
    const customerByKey = new Map<string, any>();
    for (let i = 1; i <= 21; i++) {
      const doc = {
        _id: `id-${i}`,
        customerId: `C${i}`,
        name: `Member ${i}`,
        referralCode: i === 1 ? 'VND-TOP' : `C${i - 1}`,
        referralType: i === 1 ? 'vendor' : 'customer',
        vendor_id: 'VND-TOP',
        level: 1,
        token: 1,
      };
      customerByKey.set(`c${i}`, doc);
      customerByKey.set(`id-${i}`, doc);
    }

    const newMember = {
      _id: 'id-22',
      customerId: 'C22',
      name: 'Member 22',
      referralCode: 'C21',
      referralType: 'customer',
      vendor_id: 'VND-TOP',
    };

    const res = await traceSignupRewardChain({
      member: newMember,
      customerByKey,
      resolveVendor: async (code) =>
        code === 'VND-TOP' ? { _id: 'vtop', member_code: 'VND-TOP', Name: 'Top Vendor', tokens: 5 } : null,
      maxCap: 20,
    });

    expect(res.customerStepsRaw).toHaveLength(20);
    expect(res.vendorStepsRaw).toHaveLength(0);
    expect(res.totalTokensDistributed).toBe(20);
    expect(res.cappedAtMax).toBe(true);
    expect(res.cappedNodesRaw.length).toBeGreaterThan(0);
  });

  it('routes direct vendor referrals directly to vendor hierarchy with 0 customer steps', async () => {
    const newMember = {
      _id: 'cust-v',
      customerId: '652099',
      name: 'Direct Buyer',
      referralCode: 'VND-1',
      referralType: 'vendor',
      vendor_id: 'VND-1',
    };

    const vendors = new Map<string, any>([
      ['vnd-1', { _id: 'v1', member_code: 'VND-1', Name: 'Direct Vendor', sponsor_id: 'VND-2', token: 4 }],
      ['vnd-2', { _id: 'v2', member_code: 'VND-2', Name: 'Upline Vendor', token: 9 }],
    ]);

    const res = await traceSignupRewardChain({
      member: newMember,
      customerByKey: new Map(),
      resolveVendor: async (code) => vendors.get(code.toLowerCase()) || null,
      maxCap: 20,
    });

    expect(res.customerStepsRaw).toHaveLength(0);
    expect(res.vendorStepsRaw.map((v) => v.code)).toEqual(['VND-1', 'VND-2']);
    expect(res.vendorStepsRaw[0].relation).toBe('Direct Vendor Referrer');
    expect(res.totalTokensDistributed).toBe(2);
  });
});

