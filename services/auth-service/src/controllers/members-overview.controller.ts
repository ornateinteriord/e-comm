import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { Customer } from '../models/customer.model.js';
import { ReferralRewardEvent } from '../models/referral-reward-event.model.js';
import { buildCustomerQuery, buildVendorQuery } from '../utils/referral.js';
import { buildDateRangeCondition } from '../utils/date-filter.js';

const MAX_TOTAL_TOKENS = 20;

export interface TreeRewardNode {
  stepOrder: number;
  entityType: 'customer' | 'vendor';
  entityId: string;
  displayCode: string;
  name: string;
  firmName?: string;
  mobileNumber?: string;
  email?: string;
  relation: string;
  levelBefore: number | null;
  levelAfter: number | null;
  levelDelta: number;
  tokenBefore: number;
  tokenAfter: number;
  tokenDelta: number;
  liveLevel: number | null;
  liveToken: number;
  reconstructionNote?: string;
}

function getEcashDb(): any {
  const client =
    typeof (mongoose.connection as any).getClient === 'function'
      ? (mongoose.connection as any).getClient()
      : (mongoose.connection as any).client;
  return client ? client.db('e-cash') : (mongoose.connection.useDb('e-cash') as any).db;
}

function getCustomerKeys(c: any): string[] {
  const keys = new Set<string>();
  const rawVals = [
    c._id ? String(c._id) : '',
    c.userId,
    c.customerId,
    c.customer_id,
    c.email,
    c.username,
    c.mobileNumber,
    c.phone,
  ];
  for (const val of rawVals) {
    if (!val) continue;
    const trimmed = String(val).trim();
    if (!trimmed) continue;
    keys.add(trimmed.toLowerCase());
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length === 10) {
      keys.add(digits);
      keys.add(`+91${digits}`);
      keys.add(`91${digits}`);
      keys.add(`0${digits}`);
    } else if (digits.length === 12 && digits.startsWith('91')) {
      const ten = digits.slice(2);
      keys.add(ten);
      keys.add(`+91${ten}`);
      keys.add(`91${ten}`);
      keys.add(`0${ten}`);
    }
  }
  return Array.from(keys);
}

function getVendorCode(v: any, fallback = ''): string {
  return String(
    v?.member_code ||
      v?.Member_Code ||
      v?.Member_code ||
      v?.member_Code ||
      v?.Member_id ||
      v?.member_id ||
      v?.mobileno ||
      fallback,
  ).trim();
}

function getVendorName(v: any): string {
  return String(
    v?.Name ||
      v?.name ||
      v?.firm_name ||
      v?.Firm_name ||
      v?.shop_name ||
      v?.Shop_name ||
      v?.business_name ||
      'Vendor',
  ).trim();
}

function getVendorFirm(v: any): string | undefined {
  const f = v?.firm_name || v?.Firm_name || v?.shop_name || v?.Shop_name || v?.business_name;
  return f ? String(f).trim() : undefined;
}

function getVendorMobile(v: any): string | undefined {
  const m = v?.mobileno || v?.MobileNo || v?.contactno || v?.ContactNo;
  return m ? String(m).trim() : undefined;
}

function getVendorEmail(v: any): string | undefined {
  const e = v?.email || v?.Email || v?.emailid || v?.EmailId || v?.email_id;
  return e ? String(e).trim() : undefined;
}

function getVendorLiveToken(v: any): number {
  return Math.max(Number(v?.tokens ?? 0), Number(v?.token ?? 0));
}

function getVendorKeys(v: any): string[] {
  const keys = new Set<string>();
  const rawVals = [
    v._id ? String(v._id) : '',
    v.Member_id,
    v.member_id,
    v.member_code,
    v.Member_Code,
    v.Member_code,
    v.member_Code,
    v.mobileno,
    v.MobileNo,
    v.contactno,
    v.ContactNo,
    v.email,
    v.Email,
    v.emailid,
    v.EmailId,
    v.email_id,
  ];
  for (const val of rawVals) {
    if (!val) continue;
    const trimmed = String(val).trim();
    if (!trimmed) continue;
    keys.add(trimmed.toLowerCase());
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length === 10) {
      keys.add(digits);
      keys.add(`+91${digits}`);
      keys.add(`91${digits}`);
      keys.add(`0${digits}`);
    } else if (digits.length === 12 && digits.startsWith('91')) {
      const ten = digits.slice(2);
      keys.add(ten);
      keys.add(`+91${ten}`);
      keys.add(`91${ten}`);
      keys.add(`0${ten}`);
    }
  }
  return Array.from(keys);
}

function buildSearchFilter(rawSearch: string) {
  const search = rawSearch.trim();
  if (!search) return {};
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const orConditions: any[] = [
    { name: { $regex: escaped, $options: 'i' } },
    { fullName: { $regex: escaped, $options: 'i' } },
    { email: { $regex: escaped, $options: 'i' } },
    { mobileNumber: { $regex: escaped, $options: 'i' } },
    { phone: { $regex: escaped, $options: 'i' } },
    { username: { $regex: escaped, $options: 'i' } },
    { customerId: { $regex: escaped, $options: 'i' } },
    { customer_id: { $regex: escaped, $options: 'i' } },
    { userId: { $regex: escaped, $options: 'i' } },
    { referralCode: { $regex: escaped, $options: 'i' } },
    { referralName: { $regex: escaped, $options: 'i' } },
    { vendor_id: { $regex: escaped, $options: 'i' } },
    { vendor_name: { $regex: escaped, $options: 'i' } },
  ];

  const digits = search.replace(/\D/g, '');
  if (digits.length >= 6) {
    const tail = digits.length >= 10 ? digits.slice(-10) : digits;
    orConditions.push({ mobileNumber: { $regex: tail, $options: 'i' } });
    orConditions.push({ phone: { $regex: tail, $options: 'i' } });
    orConditions.push({ customerId: { $regex: tail, $options: 'i' } });
    orConditions.push({ referralCode: { $regex: tail, $options: 'i' } });
    orConditions.push({ vendor_id: { $regex: tail, $options: 'i' } });
  }

  if (mongoose.Types.ObjectId.isValid(search)) {
    orConditions.push({ _id: new mongoose.Types.ObjectId(search) });
  }

  return { $or: orConditions };
}

/**
 * Pure chain tracer matching applyReferralRewards() rules exactly:
 * - Walks customer uplines (level +1, token +1) until 20 tokens or vendor boundary.
 * - Then walks vendor introducer_hierarchy / sponsor_id (token +1, no level increment) up to 20 tokens total.
 */
export async function traceSignupRewardChain(params: {
  member: any;
  customerByKey: Map<string, any>;
  resolveVendor: (code: string) => Promise<any | null>;
  preloadVendors?: (codes: string[]) => Promise<void>;
  maxCap?: number;
  collectBeyondCap?: number;
}) {
  const { member, customerByKey, resolveVendor, preloadVendors, maxCap = MAX_TOTAL_TOKENS, collectBeyondCap = 5 } = params;

  const customerStepsRaw: Array<{ doc: any; hop: number; relation: string }> = [];
  const vendorStepsRaw: Array<{ doc: any; code: string; hop: number; relation: string }> = [];
  const cappedNodesRaw: Array<{ entityType: 'customer' | 'vendor'; code: string; name: string; reason: string }> = [];

  const visitedCustomers = new Set<string>(getCustomerKeys(member));
  const visitedVendors = new Set<string>();

  let tokensCount = 0;
  let reachedVendorId: string | null = null;
  let stoppedReason = 'No referrer attached';

  const refType = member.referralType;
  const refCode = String(member.referralCode || '').trim();

  if (refType === 'vendor') {
    reachedVendorId = String(member.vendor_id || refCode || '').trim() || null;
    if (!reachedVendorId) {
      stoppedReason = 'No vendor referral code recorded';
    }
  } else if (refCode) {
    let currentCode: string | null = refCode;
    let custHop = 0;

    while (currentCode) {
      const norm = currentCode.trim().toLowerCase();
      if (!norm || visitedCustomers.has(norm)) {
        stoppedReason = 'Circular or duplicate customer reference reached';
        break;
      }

      const custDoc = customerByKey.get(norm);
      if (custDoc) {
        for (const k of getCustomerKeys(custDoc)) visitedCustomers.add(k);
        custHop++;

        if (tokensCount < maxCap) {
          customerStepsRaw.push({
            doc: custDoc,
            hop: custHop,
            relation: custHop === 1 ? 'Direct Referrer' : `Upline Member (Hop ${custHop})`,
          });
          tokensCount++;
          if (tokensCount >= maxCap && collectBeyondCap === 0) {
            stoppedReason = `Stopped at ${maxCap}-token ceiling`;
            break;
          }
        } else {
          stoppedReason = `Stopped at ${maxCap}-token ceiling`;
          if (cappedNodesRaw.length < collectBeyondCap) {
            cappedNodesRaw.push({
              entityType: 'customer',
              code: String(custDoc.customerId || custDoc.customer_id || custDoc._id),
              name: custDoc.fullName || custDoc.name || 'Customer',
              reason: `20-token ceiling reached before Hop ${custHop}`,
            });
          }
          if (cappedNodesRaw.length >= collectBeyondCap) {
            break;
          }
        }

        const parentRef = String(custDoc.referralCode || '').trim();
        const parentType = custDoc.referralType;

        if (parentType === 'vendor' || (!parentType && custDoc.vendor_id)) {
          reachedVendorId = String(custDoc.vendor_id || parentRef || '').trim() || null;
          currentCode = null;
        } else if (parentRef) {
          const parentCust = customerByKey.get(parentRef.toLowerCase());
          if (parentCust && String(parentCust._id) !== String(custDoc._id)) {
            currentCode = String(parentCust.customerId || parentCust.customer_id || parentRef);
          } else {
            reachedVendorId = String(custDoc.vendor_id || parentRef || '').trim() || null;
            currentCode = null;
          }
        } else if (custDoc.vendor_id) {
          reachedVendorId = String(custDoc.vendor_id).trim();
          currentCode = null;
        } else {
          stoppedReason = 'Customer upline chain completed (no further sponsor)';
          currentCode = null;
        }
      } else {
        reachedVendorId = currentCode;
        currentCode = null;
      }
    }
  } else if (member.vendor_id) {
    reachedVendorId = String(member.vendor_id).trim();
  }

  // Phase 2: Vendor Hierarchy
  if (reachedVendorId && (tokensCount < maxCap || cappedNodesRaw.length < collectBeyondCap)) {
    const queue: string[] = [reachedVendorId];
    let vendorHop = 0;

    while (queue.length > 0) {
      const vId = queue.shift()!;
      const norm = vId.trim().toLowerCase();
      if (!norm || visitedVendors.has(norm)) continue;
      visitedVendors.add(norm);

      const vDoc = await resolveVendor(vId);
      if (vDoc) {
        for (const vk of getVendorKeys(vDoc)) visitedVendors.add(vk);
        vendorHop++;
        const canonicalCode = getVendorCode(vDoc, vId);

        if (tokensCount < maxCap) {
          vendorStepsRaw.push({
            doc: vDoc,
            code: canonicalCode,
            hop: vendorHop,
            relation:
              vendorHop === 1
                ? refType === 'vendor'
                  ? 'Direct Vendor Referrer'
                  : 'Attributed Vendor'
                : `Upline Vendor (Tier ${vendorHop})`,
          });
          tokensCount++;
          if (tokensCount >= maxCap && collectBeyondCap === 0) {
            stoppedReason = `Stopped at ${maxCap}-token ceiling`;
            break;
          }
        } else {
          stoppedReason = `Stopped at ${maxCap}-token ceiling`;
          if (cappedNodesRaw.length < collectBeyondCap) {
            cappedNodesRaw.push({
              entityType: 'vendor',
              code: canonicalCode,
              name: getVendorName(vDoc),
              reason: `20-token ceiling reached before Vendor Tier ${vendorHop}`,
            });
          }
          if (cappedNodesRaw.length >= collectBeyondCap) {
            break;
          }
        }

        if (Array.isArray(vDoc.introducer_hierarchy) && vDoc.introducer_hierarchy.length > 0) {
          const newParents: string[] = [];
          for (const parentId of vDoc.introducer_hierarchy) {
            const cleanParent = String(parentId || '').trim();
            if (cleanParent && !visitedVendors.has(cleanParent.toLowerCase())) {
              queue.push(cleanParent);
              newParents.push(cleanParent);
            }
          }
          if (preloadVendors && newParents.length > 1) {
            await preloadVendors(newParents);
          }
        } else {
          const directParent = String(vDoc.introducer || vDoc.sponsor_id || vDoc.Sponsor_code || '').trim();
          if (directParent && !visitedVendors.has(directParent.toLowerCase())) {
            queue.push(directParent);
          }
        }
      } else if (vendorHop === 0) {
        stoppedReason = `Vendor "${reachedVendorId}" not found in e-cash vendor_tbl`;
      }
    }

    if (tokensCount < maxCap && vendorStepsRaw.length > 0) {
      stoppedReason = 'Completed full customer & vendor upline hierarchy';
    }
  } else if (reachedVendorId && tokensCount >= maxCap && cappedNodesRaw.length < collectBeyondCap) {
    const vDoc = await resolveVendor(reachedVendorId);
    if (vDoc) {
      cappedNodesRaw.push({
        entityType: 'vendor',
        code: getVendorCode(vDoc, reachedVendorId),
        name: getVendorName(vDoc),
        reason: `20-token ceiling already reached across ${maxCap} customer hops`,
      });
    }
  }

  return {
    customerStepsRaw,
    vendorStepsRaw,
    cappedNodesRaw,
    totalTokensDistributed: tokensCount,
    cappedAtMax: tokensCount >= maxCap,
    stoppedReason,
  };
}

// GET /api/v1/admin/customers/members-overview
export async function adminListMembersOverview(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20)));
    const search = req.query.search ? String(req.query.search).trim() : '';
    const filterMode = req.query.filter ? String(req.query.filter).trim() : 'all';
    const sortParam = req.query.sort ? String(req.query.sort).trim() : 'newest';
    const dateRange = buildDateRangeCondition(req.query.dateFrom, req.query.dateTo);

    const baseFilter: any = buildSearchFilter(search);
    const modeConditions: any[] = [];
    if (filterMode === 'customer_referred') {
      modeConditions.push({ referralType: 'customer' });
    } else if (filterMode === 'vendor_referred') {
      modeConditions.push({ referralType: 'vendor' });
    } else if (filterMode === 'with_growth') {
      modeConditions.push({ $or: [{ level: { $gt: 0 } }, { token: { $gt: 0 } }] });
    } else if (filterMode === 'no_growth') {
      modeConditions.push({ level: { $lte: 0 }, token: { $lte: 0 } });
    }
    if (dateRange) {
      modeConditions.push({ createdAt: dateRange });
    }

    const queryFilter =
      Object.keys(baseFilter).length > 0 && modeConditions.length > 0
        ? { $and: [baseFilter, ...modeConditions] }
        : modeConditions.length > 1
        ? { $and: modeConditions }
        : modeConditions.length === 1
        ? modeConditions[0]
        : baseFilter;

    const sortSpec: Record<string, 1 | -1> =
      sortParam === 'oldest'
        ? { createdAt: 1, _id: 1 }
        : sortParam === 'level_desc'
        ? { level: -1, token: -1, createdAt: -1 }
        : sortParam === 'token_desc'
        ? { token: -1, level: -1, createdAt: -1 }
        : { createdAt: -1, _id: -1 };

    const [
      items,
      total,
      totalMembers,
      customerReferredCount,
      vendorReferredCount,
      membersWithGrowthCount,
      recordedEventsCount,
    ] = await Promise.all([
      Customer.find(queryFilter)
        .sort(sortSpec)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Customer.countDocuments(queryFilter),
      Customer.countDocuments({}),
      Customer.countDocuments({ referralType: 'customer' }),
      Customer.countDocuments({ referralType: 'vendor' }),
      Customer.countDocuments({ $or: [{ level: { $gt: 0 } }, { token: { $gt: 0 } }] }),
      ReferralRewardEvent.countDocuments({}),
    ]);

    const ecashDb = getEcashDb();
    const vendorCache = new Map<string, any | null>();
    const customerCache = new Map<string, any | null>();

    const resolveVendor = async (code?: string | null) => {
      const clean = String(code || '').trim();
      if (!clean) return null;
      const key = clean.toLowerCase();
      if (vendorCache.has(key)) return vendorCache.get(key) ?? null;
      try {
        const doc = ecashDb ? await ecashDb.collection('vendor_tbl').findOne(buildVendorQuery(clean)) : null;
        vendorCache.set(key, doc || null);
        if (doc) {
          for (const vk of getVendorKeys(doc)) vendorCache.set(vk, doc);
        }
        return doc || null;
      } catch {
        vendorCache.set(key, null);
        return null;
      }
    };

    const resolveCustomer = async (code?: string | null) => {
      const clean = String(code || '').trim();
      if (!clean) return null;
      const key = clean.toLowerCase();
      if (customerCache.has(key)) return customerCache.get(key) ?? null;
      try {
        const doc = await Customer.findOne(buildCustomerQuery(clean))
          .select('_id customerId customer_id userId name fullName email mobileNumber phone level token referralCode referralName referralType vendor_id vendor_name')
          .lean();
        customerCache.set(key, doc || null);
        if (doc) {
          for (const ck of getCustomerKeys(doc)) customerCache.set(ck, doc);
        }
        return doc || null;
      } catch {
        customerCache.set(key, null);
        return null;
      }
    };

    const itemObjectIds = items.map((c: any) => String(c._id));
    const allLookupCodesForPage = Array.from(
      new Set(
        items.flatMap((c: any) =>
          [c.customerId, c.customer_id, c.mobileNumber, c.phone, String(c._id)].filter(Boolean).map(String),
        ),
      ),
    );

    // Pre-collect all referrer codes & vendor IDs from this page to batch-fetch before enriching
    const pageRefCustomerCodes = Array.from(
      new Set(
        items
          .filter((c: any) => {
            const refType = c.referralType || (c.vendor_id && !c.referralCode ? 'vendor' : 'customer');
            return refType !== 'vendor' && c.referralCode;
          })
          .map((c: any) => String(c.referralCode).trim())
          .filter(Boolean),
      ),
    );
    const pageVendorCodes = Array.from(
      new Set(
        items
          .flatMap((c: any) => [c.vendor_id, c.referralCode])
          .map((x: any) => String(x || '').trim())
          .filter(Boolean),
      ),
    );

    const customerOrClauses = pageRefCustomerCodes.flatMap((code) => buildCustomerQuery(code).$or || []);
    const vendorOrClauses = pageVendorCodes.flatMap((code) => buildVendorQuery(code).$or || []);

    const [events, downlineMatchDocs, preloadedCustomers, preloadedVendors] = await Promise.all([
      itemObjectIds.length > 0
        ? ReferralRewardEvent.find({ newCustomerId: { $in: itemObjectIds } }).lean()
        : Promise.resolve([]),
      allLookupCodesForPage.length > 0
        ? Customer.find({ referralCode: { $in: allLookupCodesForPage } })
            .select('referralCode')
            .lean()
        : Promise.resolve([]),
      customerOrClauses.length > 0
        ? Customer.find({ $or: customerOrClauses })
            .select('_id customerId customer_id userId name fullName email mobileNumber phone level token referralCode referralName referralType vendor_id vendor_name')
            .lean()
        : Promise.resolve([]),
      ecashDb && vendorOrClauses.length > 0
        ? ecashDb.collection('vendor_tbl').find({ $or: vendorOrClauses }).toArray().catch(() => [])
        : Promise.resolve([]),
    ]);

    for (const cDoc of preloadedCustomers) {
      for (const ck of getCustomerKeys(cDoc)) customerCache.set(ck, cDoc);
    }
    for (const vDoc of preloadedVendors) {
      for (const vk of getVendorKeys(vDoc)) vendorCache.set(vk, vDoc);
    }

    const eventByCustomerId = new Map(events.map((ev: any) => [String(ev.newCustomerId), ev]));

    const downlineCountByCode = new Map<string, number>();
    for (const d of downlineMatchDocs) {
      const rc = String((d as any).referralCode || '').trim().toLowerCase();
      if (rc) downlineCountByCode.set(rc, (downlineCountByCode.get(rc) || 0) + 1);
    }

    const enrichedItems = await Promise.all(
      items.map(async (c: any) => {
        const refType = c.referralType || (c.vendor_id && !c.referralCode ? 'vendor' : 'customer');
        const refCode = c.referralCode ? String(c.referralCode).trim() : null;

        let referrer: any = null;
        if (refCode) {
          if (refType === 'vendor') {
            const vDoc = await resolveVendor(refCode);
            referrer = {
              code: vDoc ? getVendorCode(vDoc, refCode) : refCode,
              name: vDoc ? getVendorName(vDoc) : c.referralName || 'Vendor',
              type: 'vendor',
              mobileNumber: vDoc ? getVendorMobile(vDoc) : undefined,
              email: vDoc ? getVendorEmail(vDoc) : undefined,
              liveLevel: null,
              liveToken: vDoc ? getVendorLiveToken(vDoc) : null,
            };
          } else {
            const cDoc = await resolveCustomer(refCode);
            if (cDoc) {
              referrer = {
                id: String(cDoc._id),
                code: String(cDoc.customerId || cDoc.customer_id || refCode),
                name: cDoc.fullName || cDoc.name || c.referralName || 'Customer',
                type: 'customer',
                mobileNumber: cDoc.mobileNumber || cDoc.phone,
                email: cDoc.email,
                liveLevel: Number(cDoc.level ?? 0),
                liveToken: Number(cDoc.token ?? 0),
              };
            } else {
              const vDoc = await resolveVendor(refCode);
              referrer = {
                code: vDoc ? getVendorCode(vDoc, refCode) : refCode,
                name: vDoc ? getVendorName(vDoc) : c.referralName || 'Referrer',
                type: vDoc ? 'vendor' : refType,
                mobileNumber: vDoc ? getVendorMobile(vDoc) : undefined,
                email: vDoc ? getVendorEmail(vDoc) : undefined,
                liveLevel: null,
                liveToken: vDoc ? getVendorLiveToken(vDoc) : null,
              };
            }
          }
        }

        const rawVendorId = c.vendor_id || (refType === 'vendor' ? refCode : null);
        let vendor: any = null;
        if (rawVendorId) {
          const vDoc = await resolveVendor(rawVendorId);
          vendor = {
            vendorId: vDoc ? getVendorCode(vDoc, rawVendorId) : String(rawVendorId),
            vendorName: vDoc ? getVendorName(vDoc) : c.vendor_name || 'Vendor',
            firmName: vDoc ? getVendorFirm(vDoc) : undefined,
            mobileNumber: vDoc ? getVendorMobile(vDoc) : undefined,
            email: vDoc ? getVendorEmail(vDoc) : undefined,
            liveToken: vDoc ? getVendorLiveToken(vDoc) : null,
            introducerCount: Array.isArray(vDoc?.introducer_hierarchy)
              ? vDoc.introducer_hierarchy.length
              : vDoc?.introducer || vDoc?.sponsor_id || vDoc?.Sponsor_code
              ? 1
              : 0,
          };
        }

        const ev = eventByCustomerId.get(String(c._id));
        const memberKeys = [c.customerId, c.customer_id, c.mobileNumber, c.phone, String(c._id)]
          .filter(Boolean)
          .map((x) => String(x).trim().toLowerCase());
        const directReferralsCount = memberKeys.reduce((maxCount, k) => {
          return Math.max(maxCount, downlineCountByCode.get(k) || 0);
        }, 0);

        return {
          id: String(c._id),
          userId: String(c.userId || c._id),
          customerId: c.customerId || c.customer_id || String(c._id),
          name: c.fullName || c.name || 'Customer',
          email: c.email,
          mobileNumber: c.mobileNumber || c.phone || null,
          username: c.username || null,
          role: c.role || 'customer',
          level: Number(c.level ?? 0),
          token: Number(c.token ?? 0),
          walletBalance: Number(c.walletBalance ?? 0),
          totalOrders: Number(c.totalOrders ?? 0),
          totalSpent: Number(c.totalSpent ?? 0),
          referralCode: refCode,
          referralName: c.referralName || null,
          referralType: refType,
          vendorId: vendor?.vendorId || c.vendor_id || null,
          vendorName: vendor?.vendorName || c.vendor_name || null,
          referrer,
          vendor,
          directReferralsCount,
          rewardEventSummary: ev
            ? {
                hasRecordedSnapshot: true,
                totalTokensDistributed: ev.totalTokensDistributed,
                customerStepsCount: ev.customerStepsCount,
                vendorStepsCount: ev.vendorStepsCount,
                cappedAtMax: ev.cappedAtMax,
              }
            : null,
          isActive: c.isActive !== false,
          emailVerified: Boolean(c.emailVerified || c.isEmailVerified),
          createdAt: c.createdAt,
        };
      }),
    );

    res.json({
      success: true,
      data: {
        items: enrichedItems,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasNextPage: page * limit < total,
          hasPrevPage: page > 1,
        },
        summary: {
          totalMembers,
          customerReferredCount,
          vendorReferredCount,
          membersWithGrowthCount,
          recordedEventsCount,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/v1/admin/customers/members-overview/:id/tree
export async function adminGetMemberOverviewTree(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawId = Array.isArray(req.params.id) ? req.params.id[0] : String(req.params.id || '').trim();
    if (!rawId) {
      res.status(400).json({ success: false, error: { code: 'INVALID_ID', message: 'Member ID is required.' } });
      return;
    }

    const member = await Customer.findOne(buildCustomerQuery(rawId)).lean();
    if (!member) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Member not found.' } });
      return;
    }

    // Load lightweight customer graph and recorded event in parallel
    const [allCustomers, recordedEvent] = await Promise.all([
      Customer.find({})
        .select('_id userId customerId customer_id name fullName email mobileNumber phone username level token referralCode referralName referralType vendor_id vendor_name createdAt')
        .lean(),
      ReferralRewardEvent.findOne({ newCustomerId: String(member._id) }).lean(),
    ]);

    const customerByKey = new Map<string, any>();
    for (const c of allCustomers) {
      for (const k of getCustomerKeys(c)) {
        if (!customerByKey.has(k)) customerByKey.set(k, c);
      }
    }

    const ecashDb = getEcashDb();
    const vendorCache = new Map<string, any | null>();
    const preloadVendors = async (codes: string[]) => {
      if (!ecashDb || codes.length === 0) return;
      const missing = Array.from(new Set(codes.map((c) => String(c || '').trim()).filter((c) => c && !vendorCache.has(c.toLowerCase()))));
      if (missing.length === 0) return;
      try {
        const orClauses = missing.flatMap((code) => buildVendorQuery(code).$or || []);
        if (orClauses.length === 0) return;
        const docs = await ecashDb.collection('vendor_tbl').find({ $or: orClauses }).toArray();
        for (const doc of docs) {
          for (const vk of getVendorKeys(doc)) vendorCache.set(vk, doc);
        }
        for (const code of missing) {
          const key = code.toLowerCase();
          if (!vendorCache.has(key)) vendorCache.set(key, null);
        }
      } catch {
        // non-fatal batch preload fallback
      }
    };

    const resolveVendor = async (code: string) => {
      const clean = String(code || '').trim();
      if (!clean) return null;
      const key = clean.toLowerCase();
      if (vendorCache.has(key)) return vendorCache.get(key) ?? null;
      try {
        const doc = ecashDb ? await ecashDb.collection('vendor_tbl').findOne(buildVendorQuery(clean)) : null;
        vendorCache.set(key, doc || null);
        if (doc) {
          for (const vk of getVendorKeys(doc)) vendorCache.set(vk, doc);
        }
        return doc || null;
      } catch {
        vendorCache.set(key, null);
        return null;
      }
    };

    // Batch-preload all vendor codes referenced by this member, recorded steps, or legacy chain
    const initialVendorCodes: string[] = [];
    if (member.vendor_id) initialVendorCodes.push(String(member.vendor_id));
    if (member.referralCode && (member.referralType === 'vendor' || !customerByKey.has(String(member.referralCode).trim().toLowerCase()))) {
      initialVendorCodes.push(String(member.referralCode));
    }
    if (recordedEvent && Array.isArray(recordedEvent.steps)) {
      for (const s of recordedEvent.steps) {
        if (s.entityType === 'vendor' && s.displayCode) {
          initialVendorCodes.push(String(s.displayCode));
        }
      }
    } else {
      for (const c of allCustomers) {
        if (c.vendor_id) initialVendorCodes.push(String(c.vendor_id));
        if (c.referralCode && (c.referralType === 'vendor' || !customerByKey.has(String(c.referralCode).trim().toLowerCase()))) {
          initialVendorCodes.push(String(c.referralCode));
        }
      }
    }
    await preloadVendors(initialVendorCodes);

    const chainResult = await traceSignupRewardChain({
      member,
      customerByKey,
      resolveVendor,
      preloadVendors,
      maxCap: MAX_TOTAL_TOKENS,
    });

    let customerSteps: TreeRewardNode[] = [];
    let vendorSteps: TreeRewardNode[] = [];
    let snapshotMode: 'recorded' | 'reconstructed' = 'reconstructed';
    let totalTokensDistributed = chainResult.totalTokensDistributed;
    let cappedAtMax = chainResult.cappedAtMax;

    if (recordedEvent && Array.isArray(recordedEvent.steps)) {
      snapshotMode = 'recorded';
      totalTokensDistributed = recordedEvent.totalTokensDistributed;
      cappedAtMax = recordedEvent.cappedAtMax;

      for (const s of recordedEvent.steps) {
        if (s.entityType === 'customer') {
          const liveDoc = customerByKey.get(String(s.entityId).toLowerCase()) || customerByKey.get(String(s.displayCode).toLowerCase());
          customerSteps.push({
            stepOrder: s.stepOrder,
            entityType: 'customer',
            entityId: s.entityId,
            displayCode: s.displayCode,
            name: s.name,
            mobileNumber: s.mobileNumber,
            email: s.email,
            relation: s.relation,
            levelBefore: s.levelBefore,
            levelAfter: s.levelAfter,
            levelDelta: s.levelDelta,
            tokenBefore: s.tokenBefore,
            tokenAfter: s.tokenAfter,
            tokenDelta: s.tokenDelta,
            liveLevel: liveDoc ? Number(liveDoc.level ?? 0) : s.levelAfter,
            liveToken: liveDoc ? Number(liveDoc.token ?? 0) : s.tokenAfter,
          });
        } else {
          const vDoc = await resolveVendor(s.displayCode);
          vendorSteps.push({
            stepOrder: s.stepOrder,
            entityType: 'vendor',
            entityId: s.entityId,
            displayCode: s.displayCode,
            name: s.name,
            firmName: vDoc ? getVendorFirm(vDoc) : undefined,
            mobileNumber: s.mobileNumber || (vDoc ? getVendorMobile(vDoc) : undefined),
            email: s.email || (vDoc ? getVendorEmail(vDoc) : undefined),
            relation: s.relation,
            levelBefore: null,
            levelAfter: null,
            levelDelta: 0,
            tokenBefore: s.tokenBefore,
            tokenAfter: s.tokenAfter,
            tokenDelta: s.tokenDelta,
            liveLevel: null,
            liveToken: vDoc ? getVendorLiveToken(vDoc) : s.tokenAfter,
          });
        }
      }
    } else {
      // Reconstruct before/after for legacy registrations by counting subsequent registrations
      // that occurred after member.createdAt and passed through each entity in this member's chain.
      const memberCreatedTime = new Date(member.createdAt || 0).getTime();
      const targetCustomerIds = new Set(chainResult.customerStepsRaw.map((s) => String(s.doc._id)));
      const targetVendorIds = new Set(chainResult.vendorStepsRaw.map((s) => String(s.doc._id)));

      const laterCustomerCount = new Map<string, number>();
      const laterVendorCount = new Map<string, number>();

      const laterMembers = allCustomers.filter((other: any) => {
        if (String(other._id) === String(member._id)) return false;
        const otherTime = new Date(other.createdAt || 0).getTime();
        if (otherTime > memberCreatedTime) return true;
        if (otherTime === memberCreatedTime && String(other._id) > String(member._id)) return true;
        return false;
      });

      for (const later of laterMembers) {
        const laterChain = await traceSignupRewardChain({
          member: later,
          customerByKey,
          resolveVendor,
          preloadVendors,
          maxCap: MAX_TOTAL_TOKENS,
          collectBeyondCap: 0,
        });
        for (const cStep of laterChain.customerStepsRaw) {
          const cid = String(cStep.doc._id);
          if (targetCustomerIds.has(cid)) {
            laterCustomerCount.set(cid, (laterCustomerCount.get(cid) || 0) + 1);
          }
        }
        for (const vStep of laterChain.vendorStepsRaw) {
          const vid = String(vStep.doc._id);
          if (targetVendorIds.has(vid)) {
            laterVendorCount.set(vid, (laterVendorCount.get(vid) || 0) + 1);
          }
        }
      }

      let orderIdx = 1;
      for (const step of chainResult.customerStepsRaw) {
        const doc = step.doc;
        const cid = String(doc._id);
        const liveLevel = Number(doc.level ?? 0);
        const liveToken = Number(doc.token ?? 0);
        const laterCount = laterCustomerCount.get(cid) || 0;

        const computedLevelAfter = liveLevel - laterCount;
        const computedTokenAfter = liveToken - laterCount;
        const hasRecordedGrowth = computedLevelAfter >= 1 || computedTokenAfter >= 1;

        const levelAfter = computedLevelAfter >= 1 ? computedLevelAfter : Math.max(0, liveLevel);
        const levelBefore = computedLevelAfter >= 1 ? Math.max(0, levelAfter - 1) : levelAfter;
        const tokenAfter = computedTokenAfter >= 1 ? computedTokenAfter : Math.max(0, liveToken);
        const tokenBefore = computedTokenAfter >= 1 ? Math.max(0, tokenAfter - 1) : tokenAfter;

        customerSteps.push({
          stepOrder: orderIdx++,
          entityType: 'customer',
          entityId: cid,
          displayCode: String(doc.customerId || doc.customer_id || cid),
          name: doc.fullName || doc.name || 'Customer',
          mobileNumber: doc.mobileNumber || doc.phone,
          email: doc.email,
          relation: step.relation,
          levelBefore,
          levelAfter,
          levelDelta: computedLevelAfter >= 1 ? 1 : 0,
          tokenBefore,
          tokenAfter,
          tokenDelta: computedTokenAfter >= 1 ? 1 : 0,
          liveLevel,
          liveToken,
          reconstructionNote: hasRecordedGrowth
            ? laterCount > 0
              ? `Adjusted for ${laterCount} later referral(s) after this signup`
              : undefined
            : 'Pre-reward legacy account (counter at 0 in DB)',
        });
      }

      for (const step of chainResult.vendorStepsRaw) {
        const vDoc = step.doc;
        const vid = String(vDoc._id);
        const liveToken = getVendorLiveToken(vDoc);
        const laterCount = laterVendorCount.get(vid) || 0;
        const computedTokenAfter = liveToken - laterCount;
        const hasRecordedGrowth = computedTokenAfter >= 1;

        const tokenAfter = computedTokenAfter >= 1 ? computedTokenAfter : Math.max(0, liveToken);
        const tokenBefore = computedTokenAfter >= 1 ? Math.max(0, tokenAfter - 1) : tokenAfter;

        vendorSteps.push({
          stepOrder: orderIdx++,
          entityType: 'vendor',
          entityId: vid,
          displayCode: step.code,
          name: getVendorName(vDoc),
          firmName: getVendorFirm(vDoc),
          mobileNumber: getVendorMobile(vDoc),
          email: getVendorEmail(vDoc),
          relation: step.relation,
          levelBefore: null,
          levelAfter: null,
          levelDelta: 0,
          tokenBefore,
          tokenAfter,
          tokenDelta: computedTokenAfter >= 1 ? 1 : 0,
          liveLevel: null,
          liveToken,
          reconstructionNote: hasRecordedGrowth
            ? laterCount > 0
              ? `Adjusted for ${laterCount} later customer signup(s)`
              : undefined
            : 'Pre-reward legacy vendor balance (0 recorded)',
        });
      }
    }

    // Resolve direct referrer & attributed vendor summary for header card
    const memberRefType = member.referralType || (member.vendor_id && !member.referralCode ? 'vendor' : 'customer');
    const directRefCode = member.referralCode ? String(member.referralCode).trim() : null;
    const directRefCustomer = directRefCode && memberRefType !== 'vendor'
      ? customerByKey.get(directRefCode.toLowerCase()) || null
      : null;
    const directRefVendor = directRefCode && !directRefCustomer ? await resolveVendor(directRefCode) : null;

    const targetVendorCode = member.vendor_id || (memberRefType === 'vendor' ? directRefCode : null);
    const attributedVendorDoc = targetVendorCode ? await resolveVendor(String(targetVendorCode)) : null;

    // Also find downline referrals made BY this member (newest first)
    const memberKeySet = new Set(getCustomerKeys(member));
    const downlineReferrals = allCustomers
      .filter((other: any) => {
        if (String(other._id) === String(member._id)) return false;
        const rc = String(other.referralCode || '').trim().toLowerCase();
        return Boolean(rc && memberKeySet.has(rc));
      })
      .sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
      .slice(0, 20)
      .map((d: any) => ({
        id: String(d._id),
        customerId: d.customerId || d.customer_id || String(d._id),
        name: d.fullName || d.name || 'Customer',
        email: d.email,
        mobileNumber: d.mobileNumber || d.phone || null,
        level: Number(d.level ?? 0),
        token: Number(d.token ?? 0),
        createdAt: d.createdAt,
      }));

    res.json({
      success: true,
      data: {
        member: {
          id: String(member._id),
          userId: String(member.userId || member._id),
          customerId: member.customerId || member.customer_id || String(member._id),
          name: member.fullName || member.name || 'Customer',
          email: member.email,
          mobileNumber: member.mobileNumber || member.phone || null,
          level: Number(member.level ?? 0),
          token: Number(member.token ?? 0),
          referralCode: directRefCode,
          referralName: member.referralName || null,
          referralType: memberRefType,
          vendorId: attributedVendorDoc ? getVendorCode(attributedVendorDoc, String(targetVendorCode || '')) : member.vendor_id || null,
          vendorName: attributedVendorDoc ? getVendorName(attributedVendorDoc) : member.vendor_name || null,
          createdAt: member.createdAt,
        },
        referrer: directRefCode
          ? directRefCustomer
            ? {
                type: 'customer',
                code: String(directRefCustomer.customerId || directRefCustomer.customer_id || directRefCode),
                name: directRefCustomer.fullName || directRefCustomer.name || member.referralName || 'Customer',
                mobileNumber: directRefCustomer.mobileNumber || directRefCustomer.phone,
                email: directRefCustomer.email,
                liveLevel: Number(directRefCustomer.level ?? 0),
                liveToken: Number(directRefCustomer.token ?? 0),
              }
            : {
                type: 'vendor',
                code: directRefVendor ? getVendorCode(directRefVendor, directRefCode) : directRefCode,
                name: directRefVendor ? getVendorName(directRefVendor) : member.referralName || 'Vendor',
                firmName: directRefVendor ? getVendorFirm(directRefVendor) : undefined,
                mobileNumber: directRefVendor ? getVendorMobile(directRefVendor) : undefined,
                email: directRefVendor ? getVendorEmail(directRefVendor) : undefined,
                liveLevel: null,
                liveToken: directRefVendor ? getVendorLiveToken(directRefVendor) : null,
              }
          : null,
        vendor: targetVendorCode
          ? {
              vendorId: attributedVendorDoc ? getVendorCode(attributedVendorDoc, String(targetVendorCode)) : String(targetVendorCode),
              vendorName: attributedVendorDoc ? getVendorName(attributedVendorDoc) : member.vendor_name || 'Vendor',
              firmName: attributedVendorDoc ? getVendorFirm(attributedVendorDoc) : undefined,
              mobileNumber: attributedVendorDoc ? getVendorMobile(attributedVendorDoc) : undefined,
              email: attributedVendorDoc ? getVendorEmail(attributedVendorDoc) : undefined,
              liveToken: attributedVendorDoc ? getVendorLiveToken(attributedVendorDoc) : null,
              introducerHierarchy: Array.isArray(attributedVendorDoc?.introducer_hierarchy)
                ? attributedVendorDoc.introducer_hierarchy
                : attributedVendorDoc?.introducer || attributedVendorDoc?.sponsor_id || attributedVendorDoc?.Sponsor_code
                ? [String(attributedVendorDoc.introducer || attributedVendorDoc.sponsor_id || attributedVendorDoc.Sponsor_code)]
                : [],
            }
          : null,
        snapshotMode,
        maxCap: MAX_TOTAL_TOKENS,
        totalTokensDistributed,
        cappedAtMax,
        stoppedReason: chainResult.stoppedReason,
        customerSteps,
        vendorSteps,
        cappedNodes: chainResult.cappedNodesRaw,
        downlineReferrals,
      },
    });
  } catch (err) {
    next(err);
  }
}
