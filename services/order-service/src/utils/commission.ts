import mongoose from 'mongoose';
import { createLogger } from '@ornate/logger';
import { Order, IOrder } from '../models/order.model.js';

const log = createLogger('order-commission');

// In-memory set to lock concurrent executions in the same process
const inFlightCommissions = new Set<string>();

export interface MarginCalculationResult {
  marginPaise: number;
  marginRupees: number;
  itemBreakdown: Array<{
    productId: string;
    sku: string;
    name: string;
    quantity: number;
    sellingPricePaise: number;
    inwardPricePaise: number;
    marginPerUnitPaise: number;
    totalItemMarginPaise: number;
  }>;
}

export interface UplineMember {
  id: string;
  name?: string;
  type: 'customer' | 'vendor';
  level: number;
  userLevel: number;
  rate: number;
}

export interface CommissionEntryBreakdown {
  level: number;
  role: string;
  beneficiaryId: string;
  beneficiaryName?: string;
  rate: number;
  amount: number;
  commissionId: string;
  userLevel?: number;
}

export interface CommissionSkippedBreakdown {
  level: number;
  role: string;
  beneficiaryId: string;
  beneficiaryName?: string;
  beneficiaryType: 'customer' | 'vendor';
  userLevel: number;
  requiredLevel: number;
  rate: number;
  skippedAmount: number;
  reason: string;
}

export interface CommissionDistributionSummary {
  orderNumber: string;
  marginRupees: number;
  totalCommissionsDistributed: number;
  recordsCount: number;
  breakdown: CommissionEntryBreakdown[];
  skipped?: CommissionSkippedBreakdown[];
}

/**
 * Returns a handle to a MongoDB database through the active mongoose connection.
 */
export function getDb(dbName: string): any {
  const client =
    typeof (mongoose.connection as any).getClient === 'function'
      ? (mongoose.connection as any).getClient()
      : (mongoose.connection as any).client;

  if (client) {
    return client.db(dbName);
  }
  return mongoose.connection.useDb(dbName).db;
}

/**
 * Calculates the total order margin based on (Selling Price - Inward Cost Price) * quantity for each item.
 */
export async function calculateOrderMargin(order: IOrder, productDb: any): Promise<MarginCalculationResult> {
  let totalMarginPaise = 0;
  const itemBreakdown: MarginCalculationResult['itemBreakdown'] = [];
  const items = order.items || [];

  const byId = new Map<string, any>();
  const bySku = new Map<string, any>();

  if (productDb && items.length > 0) {
    try {
      const objIds: mongoose.Types.ObjectId[] = [];
      const skus = new Set<string>();
      for (const item of items) {
        if (item.productId && mongoose.Types.ObjectId.isValid(item.productId)) {
          objIds.push(new mongoose.Types.ObjectId(item.productId));
        }
        if (item.sku) {
          skus.add(item.sku);
        }
      }
      const orClauses: any[] = [];
      if (objIds.length > 0) orClauses.push({ _id: { $in: objIds } });
      if (skus.size > 0) orClauses.push({ sku: { $in: Array.from(skus) } });

      if (orClauses.length > 0) {
        const products = await productDb
          .collection('products')
          .find({ $or: orClauses }, { projection: { _id: 1, sku: 1, 'pricing.inwardPrice': 1 } })
          .toArray();
        for (const p of products) {
          if (p._id) byId.set(String(p._id), p);
          if (p.sku) bySku.set(String(p.sku), p);
        }
      }
    } catch (err) {
      log.warn({ err }, 'Could not batch-fetch products for inward price lookup');
    }
  }

  for (const item of items) {
    let inwardPricePaise = 0;
    const product = byId.get(String(item.productId)) || (item.sku ? bySku.get(String(item.sku)) : undefined);
    if (product?.pricing?.inwardPrice !== undefined && product?.pricing?.inwardPrice !== null) {
      inwardPricePaise = Number(product.pricing.inwardPrice) || 0;
    }

    const sellingPricePaise = Number(item.unitApplicablePrice || item.unitSellingPrice || 0);
    const marginPerUnitPaise = Math.max(0, sellingPricePaise - inwardPricePaise);
    const qty = Math.max(1, Number(item.quantity || 1));
    const totalItemMarginPaise = marginPerUnitPaise * qty;

    totalMarginPaise += totalItemMarginPaise;

    itemBreakdown.push({
      productId: item.productId,
      sku: item.sku,
      name: item.name,
      quantity: qty,
      sellingPricePaise,
      inwardPricePaise,
      marginPerUnitPaise,
      totalItemMarginPaise,
    });
  }

  const marginRupees = Number((totalMarginPaise / 100).toFixed(2));

  return {
    marginPaise: totalMarginPaise,
    marginRupees,
    itemBreakdown,
  };
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getSearchVariants(raw: string) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return { strings: [], numbers: [], regexes: [] };
  }

  const strSet = new Set<string>();
  strSet.add(trimmed);
  strSet.add(trimmed.toLowerCase());

  const cleanDigits = trimmed.replace(/\D/g, '');
  if (cleanDigits.length === 10) {
    strSet.add(cleanDigits);
    strSet.add(`+91${cleanDigits}`);
    strSet.add(`91${cleanDigits}`);
    strSet.add(`0${cleanDigits}`);
  } else if (cleanDigits.length === 12 && cleanDigits.startsWith('91')) {
    const tenDigits = cleanDigits.slice(2);
    strSet.add(tenDigits);
    strSet.add(`+91${tenDigits}`);
    strSet.add(`91${tenDigits}`);
    strSet.add(`0${tenDigits}`);
  }

  const numbers: number[] = [];
  for (const s of strSet) {
    if (/^\d+$/.test(s)) {
      const n = Number(s);
      if (!isNaN(n)) numbers.push(n);
    }
  }

  const regexes = Array.from(strSet).map(
    (s) => new RegExp(`^${escapeRegex(s)}$`, 'i')
  );

  return { strings: Array.from(strSet), numbers, regexes };
}

export function buildVendorQuery(code: string): { $or: any[] } {
  const { strings, numbers, regexes } = getSearchVariants(code);
  const conditions: any[] = [];

  const vendorFields = [
    'Member_id',
    'member_id',
    'member_code',
    'Member_Code',
    'mobileno',
    'MobileNo',
    'contactno',
    'ContactNo',
    'email',
    'Email',
    'emailid',
    'EmailId',
    'email_id',
  ];

  for (const field of vendorFields) {
    for (const s of strings) {
      conditions.push({ [field]: s });
    }
    for (const r of regexes) {
      conditions.push({ [field]: r });
    }
  }

  const numericVendorFields = ['Member_id', 'member_id', 'member_code', 'mobileno', 'contactno'];
  for (const field of numericVendorFields) {
    for (const n of numbers) {
      conditions.push({ [field]: n });
    }
  }

  return { $or: conditions.length > 0 ? conditions : [{ Member_id: code }] };
}

const HEX_OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;

function isHexObjectId(value: string | null | undefined): boolean {
  return Boolean(value && HEX_OBJECT_ID_RE.test(String(value).trim()));
}

export function collectCustomerIdentifiers(
  customer: any,
  extraValues: Array<string | null | undefined> = [],
): Set<string> {
  const keys = new Set<string>();
  const rawVals = [
    customer?._id ? String(customer._id) : '',
    customer?.userId,
    customer?.customerId,
    customer?.customer_id,
    customer?.email,
    customer?.username,
    customer?.mobileNumber,
    customer?.phone,
    ...extraValues,
  ];
  for (const val of rawVals) {
    if (!val) continue;
    const { strings } = getSearchVariants(String(val));
    for (const s of strings) {
      keys.add(s.toLowerCase());
    }
  }
  return keys;
}

export function collectVendorIdentifiers(
  vendorDoc: any,
  extraValues: Array<string | null | undefined> = [],
): Set<string> {
  const keys = new Set<string>();
  const rawVals = [
    vendorDoc?._id ? String(vendorDoc._id) : '',
    vendorDoc?.Member_id,
    vendorDoc?.member_id,
    vendorDoc?.member_code,
    vendorDoc?.Member_Code,
    vendorDoc?.Member_code,
    vendorDoc?.member_Code,
    vendorDoc?.mobileno,
    vendorDoc?.MobileNo,
    vendorDoc?.contactno,
    vendorDoc?.ContactNo,
    vendorDoc?.email,
    vendorDoc?.Email,
    vendorDoc?.emailid,
    vendorDoc?.EmailId,
    vendorDoc?.email_id,
    ...extraValues,
  ];
  for (const val of rawVals) {
    if (!val) continue;
    const { strings } = getSearchVariants(String(val));
    for (const s of strings) {
      keys.add(s.toLowerCase());
    }
  }
  return keys;
}

export function matchesAnyIdentifier(
  candidate: string | null | undefined,
  identifierSet: Set<string>,
): boolean {
  const raw = String(candidate || '').trim();
  if (!raw || identifierSet.size === 0) return false;
  const { strings } = getSearchVariants(raw);
  return strings.some((s) => identifierSet.has(s.toLowerCase()));
}

export function setsOverlap(a: Set<string>, b: Set<string>): boolean {
  for (const v of a) {
    if (b.has(v)) return true;
  }
  return false;
}

function addAllToSet(target: Set<string>, items: Set<string>): void {
  for (const v of items) {
    target.add(v);
  }
}

/**
 * Builds MongoDB $or query for customers matching:
 * customerId, customer_id, email, mobileNumber, phone, username, userId.
 * NOTE: referralCode is explicitly NOT included here, as referralCode indicates WHO referred
 * this customer, not the customer's own identity. Including referralCode caused sponsor lookups
 * to match downline/buyer accounts when the sponsor ID was absent or queried via $or.
 */
export function buildCustomerQuery(code: string): { $or: any[] } {
  const trimmed = String(code || '').trim();
  const { strings, numbers, regexes } = getSearchVariants(trimmed);
  const conditions: any[] = [];

  if (isHexObjectId(trimmed)) {
    conditions.push({ _id: new mongoose.Types.ObjectId(trimmed) });
  }

  const customerFields = [
    'customerId',
    'customer_id',
    'email',
    'mobileNumber',
    'phone',
    'username',
    'userId',
  ];

  for (const field of customerFields) {
    for (const s of strings) {
      conditions.push({ [field]: s });
    }
    for (const r of regexes) {
      conditions.push({ [field]: r });
    }
  }

  const numericCustomerFields = ['customerId', 'customer_id', 'mobileNumber', 'phone', 'username'];
  for (const field of numericCustomerFields) {
    for (const n of numbers) {
      conditions.push({ [field]: n });
    }
  }

  return { $or: conditions.length > 0 ? conditions : [{ customerId: code }] };
}

/**
 * Finds customer document from ornate_auth.customers matching the order's user identifier.
 */
export async function findCustomerForOrder(order: any, authDb: any): Promise<any | null> {
  try {
    const rawUserId = String(order.userId || '').trim();
    if (rawUserId && rawUserId !== 'guest_user') {
      if (isHexObjectId(rawUserId)) {
        const byObjectId = await authDb
          .collection('customers')
          .findOne({ _id: new mongoose.Types.ObjectId(rawUserId) });
        if (byObjectId) return byObjectId;
      }
      const byUserId = await authDb.collection('customers').findOne(buildCustomerQuery(rawUserId));
      if (byUserId) return byUserId;
    }

    const rawEmail = String(order.customerEmail || '').trim();
    if (rawEmail) {
      return await authDb.collection('customers').findOne(buildCustomerQuery(rawEmail));
    }

    return null;
  } catch (err) {
    log.error({ err, orderId: order._id }, 'Error looking up customer for order');
    return null;
  }
}

/**
 * Resolves the upline referral chain from Level 2 up to Level 20.
 * Follows upstream customers in ornate_auth.customers, then vendors in e-cash.vendor_tbl.
 * Level 2 receives 5% commission rate, while Levels 3 to 20 receive 0.5% each.
 */
export async function traceReferralChain(
  customer: any,
  authDb: any,
  ecashDb: any,
  sponsorId: string | null,
): Promise<UplineMember[]> {
  const upline: UplineMember[] = [];
  const buyerKeys = collectCustomerIdentifiers(customer);
  const visited = new Set<string>(buyerKeys);

  const buyerObjId = isHexObjectId(customer?._id ? String(customer._id) : '')
    ? new mongoose.Types.ObjectId(String(customer._id))
    : null;

  if (sponsorId && matchesAnyIdentifier(sponsorId, buyerKeys)) {
    return upline;
  }

  if (sponsorId) {
    for (const s of getSearchVariants(String(sponsorId)).strings) {
      visited.add(s.toLowerCase());
    }
  }

  let currentLevel = 2;
  let currentCode: string | null = null;
  let reachedVendorId: string | null = null;

  // Determine where Level 2 starts based on the direct sponsor
  if (sponsorId) {
    if (customer?.referralType === 'vendor') {
      reachedVendorId = customer.vendor_id || sponsorId;
    } else {
      try {
        const sponsorQuery = {
          ...buildCustomerQuery(sponsorId),
          ...(buyerObjId ? { _id: { $ne: buyerObjId } } : {}),
        };
        const sponsorCust = await authDb.collection('customers').findOne(sponsorQuery);
        if (sponsorCust) {
          const sponsorKeys = collectCustomerIdentifiers(sponsorCust);
          if (!setsOverlap(sponsorKeys, buyerKeys)) {
            addAllToSet(visited, sponsorKeys);
            const parentRef = String(sponsorCust.referralCode || '').trim();
            const parentType = sponsorCust.referralType;
            if (parentType === 'vendor') {
              reachedVendorId = sponsorCust.vendor_id || parentRef;
            } else if (parentRef) {
              currentCode = parentRef;
            } else if (sponsorCust.vendor_id) {
              reachedVendorId = sponsorCust.vendor_id;
            }
          }
        } else {
          // Direct sponsor is a vendor in vendor_tbl
          reachedVendorId = sponsorId;
        }
      } catch (err) {
        log.warn({ err, sponsorId }, 'Error looking up sponsor for upline trace');
      }
    }
  }

  // 1. Trace upstream customers
  while (currentCode && currentLevel <= 20) {
    const custId = String(currentCode).trim();
    if (!custId || matchesAnyIdentifier(custId, visited)) break;

    try {
      const custQuery = {
        ...buildCustomerQuery(custId),
        ...(buyerObjId ? { _id: { $ne: buyerObjId } } : {}),
      };
      const custDoc = await authDb.collection('customers').findOne(custQuery);

      if (custDoc) {
        const custKeys = collectCustomerIdentifiers(custDoc);
        if (setsOverlap(custKeys, buyerKeys) || setsOverlap(custKeys, visited)) {
          addAllToSet(visited, custKeys);
          break;
        }

        const canonicalId = String(custDoc.customerId || custDoc.customer_id || custDoc.mobileNumber || custId);
        addAllToSet(visited, custKeys);
        for (const s of getSearchVariants(custId).strings) {
          visited.add(s.toLowerCase());
        }
        const userLevel = Number(custDoc.level ?? 0);

        upline.push({
          id: canonicalId,
          name: custDoc.fullName || custDoc.name || 'Customer',
          type: 'customer',
          level: currentLevel,
          userLevel,
          rate: currentLevel === 2 ? 5 : 0.5,
        });
        currentLevel++;

        if (currentLevel > 20) break;

        const parentRef = String(custDoc.referralCode || '').trim();
        const parentType = custDoc.referralType;

        if (parentType === 'vendor') {
          reachedVendorId = custDoc.vendor_id || parentRef;
          currentCode = null;
        } else if (parentRef) {
          currentCode = parentRef;
        } else if (custDoc.vendor_id) {
          reachedVendorId = custDoc.vendor_id;
          currentCode = null;
        } else {
          currentCode = null;
        }
      } else {
        // If code is not found in customers, it points to a vendor in vendor_tbl
        reachedVendorId = custId;
        currentCode = null;
      }
    } catch {
      break;
    }
  }

  // 2. Trace upstream vendors via e-cash vendor_tbl
  if (reachedVendorId && currentLevel <= 20) {
    try {
      const vendorDoc = await ecashDb.collection('vendor_tbl').findOne(buildVendorQuery(reachedVendorId));

      if (vendorDoc) {
        const canonicalVendorId = String(
          vendorDoc.member_code ||
          vendorDoc.Member_Code ||
          vendorDoc.Member_code ||
          vendorDoc.member_Code ||
          vendorDoc.Member_id ||
          vendorDoc.member_id ||
          reachedVendorId
        ).trim();

        const vendorKeys = collectVendorIdentifiers(vendorDoc, [reachedVendorId]);
        const isBuyerVendor = setsOverlap(vendorKeys, buyerKeys);
        const alreadyVisited = setsOverlap(vendorKeys, visited);

        // If this vendor is neither the buyer nor already visited (e.g. direct sponsor),
        // add this vendor into the upline chain:
        if (!isBuyerVendor && !alreadyVisited) {
          addAllToSet(visited, vendorKeys);
          const userLevel = Number(vendorDoc.level ?? 0);

          upline.push({
            id: canonicalVendorId,
            name: vendorDoc.Name || vendorDoc.name || vendorDoc.firm_name || 'Vendor',
            type: 'vendor',
            level: currentLevel,
            userLevel,
            rate: currentLevel === 2 ? 5 : 0.5,
          });
          currentLevel++;
        } else {
          addAllToSet(visited, vendorKeys);
        }

        // Trace vendor's upline introducers
        // A. Check introducer_hierarchy array (batch-fetch all entries in 1 query)
        if (Array.isArray(vendorDoc.introducer_hierarchy) && vendorDoc.introducer_hierarchy.length > 0) {
          const hierarchyIds = vendorDoc.introducer_hierarchy
            .map((id: any) => String(id || '').trim())
            .filter((cleanId: string) => Boolean(cleanId) && !matchesAnyIdentifier(cleanId, visited));

          const hierarchyVendorMap = new Map<string, any>();
          if (hierarchyIds.length > 0) {
            try {
              const orClauses = hierarchyIds.flatMap((id: string) => buildVendorQuery(id).$or || []);
              if (orClauses.length > 0) {
                const hDocs = await ecashDb.collection('vendor_tbl').find({ $or: orClauses }).toArray();
                for (const hDoc of hDocs) {
                  for (const hk of collectVendorIdentifiers(hDoc)) {
                    hierarchyVendorMap.set(hk, hDoc);
                  }
                }
              }
            } catch {}
          }

          for (const uplineId of vendorDoc.introducer_hierarchy) {
            if (currentLevel > 20) break;
            const cleanId = String(uplineId || '').trim();
            if (!cleanId || matchesAnyIdentifier(cleanId, visited)) continue;

            const uDoc =
              hierarchyVendorMap.get(cleanId.toLowerCase()) ||
              (() => {
                for (const s of getSearchVariants(cleanId).strings) {
                  const found = hierarchyVendorMap.get(s.toLowerCase());
                  if (found) return found;
                }
                return null;
              })();

            const uKeys = collectVendorIdentifiers(uDoc, [cleanId]);
            if (setsOverlap(uKeys, buyerKeys) || setsOverlap(uKeys, visited)) {
              addAllToSet(visited, uKeys);
              continue;
            }
            addAllToSet(visited, uKeys);

            const vName = uDoc?.Name || uDoc?.name || uDoc?.firm_name || 'Vendor';
            const vLevel = Number(uDoc?.level ?? 0);
            upline.push({
              id: cleanId,
              name: vName,
              type: 'vendor',
              level: currentLevel,
              userLevel: vLevel,
              rate: currentLevel === 2 ? 5 : 0.5,
            });
            currentLevel++;
          }
        }

        // B. Also traverse sponsor_id / introducer / Sponsor_code
        let currentVendor = vendorDoc;
        let vHops = 0;
        while (currentVendor && currentLevel <= 20 && vHops < 20) {
          const nextVId = String(currentVendor.sponsor_id || currentVendor.introducer || currentVendor.Sponsor_code || '').trim();
          if (!nextVId) break;

          let nextDoc: any = null;
          try {
            nextDoc = await ecashDb.collection('vendor_tbl').findOne(buildVendorQuery(nextVId));
          } catch {}

          const nextKeys = collectVendorIdentifiers(nextDoc, [nextVId]);
          if (!setsOverlap(nextKeys, buyerKeys) && !setsOverlap(nextKeys, visited)) {
            addAllToSet(visited, nextKeys);
            const vName = nextDoc?.Name || nextDoc?.name || nextDoc?.firm_name || currentVendor.Sponsor_name || currentVendor.introducer_name || 'Vendor';
            const vLevel = Number(nextDoc?.level ?? 0);
            upline.push({
              id: nextVId,
              name: vName,
              type: 'vendor',
              level: currentLevel,
              userLevel: vLevel,
              rate: currentLevel === 2 ? 5 : 0.5,
            });
            currentLevel++;
          } else {
            addAllToSet(visited, nextKeys);
          }

          if (!nextDoc || String(nextDoc._id) === String(currentVendor._id)) break;
          currentVendor = nextDoc;
          vHops++;
        }
      }
    } catch (err) {
      log.warn({ err, reachedVendorId }, 'Error tracing vendor upline hierarchy');
    }
  }

  return upline;
}

/**
 * Main commission distribution engine with strict anti-duplicate locking:
 * 1. In-memory Set lock against parallel calls in the same process.
 * 2. Atomic MongoDB findOneAndUpdate lock on the Order document.
 * 3. Database idempotency check against e-cash.commission_tbl.
 * 4. Logs comprehensive breakdown of each commission recipient.
 */
export async function distributeOrderCommissions(orderOrDoc: any): Promise<CommissionDistributionSummary | null> {
  const orderNumber = String(orderOrDoc.orderNumber);

  // 1. In-memory concurrency lock
  if (inFlightCommissions.has(orderNumber)) {
    log.info({ orderNumber }, '[COMMISSION] Distribution already in flight for this order, skipping concurrent call');
    return null;
  }

  inFlightCommissions.add(orderNumber);
  try {
    return await executeCommissionDistribution(orderOrDoc);
  } finally {
    inFlightCommissions.delete(orderNumber);
  }
}

async function executeCommissionDistribution(orderOrDoc: any): Promise<CommissionDistributionSummary | null> {
  const orderNumber = String(orderOrDoc.orderNumber);
  log.info({ orderNumber }, '[COMMISSION] Starting distribution check');

  const authDb = getDb('ornate_auth');
  const productDb = getDb('ornate_products');
  const ecashDb = getDb('e-cash');

  // 2. Database Idempotency Check in e-cash.commission_tbl
  const existingCommission = await ecashDb.collection('commission_tbl').findOne({
    transaction_id: orderNumber,
    account_type_id: 'COMMISSION_MARGIN',
  });

  if (existingCommission) {
    log.info({ orderNumber }, '[COMMISSION] Already processed in commission_tbl. Skipping duplicate.');
    return null;
  }

  // 3. Atomic Database Lock on the Order document
  const orderId = orderOrDoc._id;
  const lockedOrder = await Order.findOneAndUpdate(
    {
      $or: [
        ...(orderId ? [{ _id: orderId }] : []),
        { orderNumber },
      ],
      commissionProcessed: { $ne: true },
    },
    {
      $set: { commissionProcessed: true },
    },
    { new: true },
  );

  if (!lockedOrder) {
    log.info({ orderNumber }, '[COMMISSION] Order already marked commissionProcessed=true. Skipping.');
    return null;
  }

  let insertedIntoCommissionTbl = false;
  try {
  // 4 & 5. Calculate Margin and Identify Customer in parallel
  const [marginResult, customer] = await Promise.all([
    calculateOrderMargin(lockedOrder, productDb),
    findCustomerForOrder(lockedOrder, authDb),
  ]);
  const marginRupees = marginResult.marginRupees;

  if (marginRupees <= 0) {
    log.info({ orderNumber, marginRupees }, '[COMMISSION] Zero or negative margin. No commission to distribute.');
    await Order.updateOne({ _id: lockedOrder._id }, { $set: { commissionMargin: 0, commissionTotal: 0, commissionBreakdown: [] } }).catch(() => {});
    return null;
  }
  const sourceId = String(customer?.mobileNumber || customer?.customerId || lockedOrder.userId || 'CUSTOMER');
  const sourceName = String(customer?.fullName || customer?.name || lockedOrder.customerName || 'Customer');
  const rawOrderUserId = String(lockedOrder.userId || '').trim();
  const buyerKeys = collectCustomerIdentifiers(customer, [
    rawOrderUserId && rawOrderUserId !== 'guest_user' ? rawOrderUserId : '',
    lockedOrder.customerEmail,
  ]);
  const buyerObjId =
    customer?._id && isHexObjectId(String(customer._id))
      ? new mongoose.Types.ObjectId(String(customer._id))
      : isHexObjectId(rawOrderUserId)
      ? new mongoose.Types.ObjectId(rawOrderUserId)
      : null;

  // Sponsor & Vendor determination
  const sponsorId = customer?.referralCode || customer?.vendor_id || null;
  const vendorId = customer?.vendor_id || customer?.referralCode || null;

  if (!sponsorId && !vendorId) {
    log.info({ orderNumber }, '[COMMISSION] Customer has neither sponsor nor vendor attached. Skipping.');
    await Order.updateOne({ _id: lockedOrder._id }, { $set: { commissionMargin: marginRupees, commissionTotal: 0, commissionBreakdown: [] } }).catch(() => {});
    return null;
  }

  const records: any[] = [];
  const breakdown: CommissionEntryBreakdown[] = [];
  const skippedBreakdown: CommissionSkippedBreakdown[] = [];
  const now = new Date();
  let totalDistributed = 0;

  // Level 1: Sponsor (5%) — never credit the buyer themselves
  const level1Amount = Number(((marginRupees * 5) / 100).toFixed(2));
  if (level1Amount > 0 && sponsorId) {
    let isSelfSponsor = matchesAnyIdentifier(sponsorId, buyerKeys);
    if (!isSelfSponsor) {
      try {
        if (customer?.referralType === 'vendor') {
          const vDoc = await ecashDb.collection('vendor_tbl').findOne(buildVendorQuery(sponsorId));
          if (vDoc && setsOverlap(collectVendorIdentifiers(vDoc), buyerKeys)) {
            isSelfSponsor = true;
          }
        } else {
          const sDoc = await authDb.collection('customers').findOne(buildCustomerQuery(sponsorId));
          if (sDoc && (
            (buyerObjId && String(sDoc._id) === String(buyerObjId)) ||
            setsOverlap(collectCustomerIdentifiers(sDoc), buyerKeys)
          )) {
            isSelfSponsor = true;
          }
        }
      } catch {}
    }

    if (isSelfSponsor) {
      log.warn({ orderNumber, sponsorId, sourceId }, '[COMMISSION] Skipping Level 1 Sponsor: beneficiary matches buyer');
      skippedBreakdown.push({
        level: 1,
        role: 'Level 1 Sponsor',
        beneficiaryId: sponsorId,
        beneficiaryName: customer?.referralName || sourceName,
        beneficiaryType: customer?.referralType === 'vendor' ? 'vendor' : 'customer',
        userLevel: Number(customer?.level ?? 0),
        requiredLevel: 1,
        rate: 5,
        skippedAmount: level1Amount,
        reason: 'Self-referral commission is blocked for buyer',
      });
    } else {
      const commId = `COM-${Date.now()}-1-${Math.floor(1000 + Math.random() * 9000)}`;
      records.push({
        commission_id: commId,
        userId: sponsorId,
        beneficiary_id: sponsorId,
        beneficiary_name: customer?.referralName || '',
        beneficiary_type: customer?.referralType === 'vendor' ? 'MEMBER' : 'CUSTOMER',
        source_id: sourceId,
        source_name: sourceName,
        source_type: 'CUSTOMER',
        transaction_id: orderNumber,
        transaction_date: now,
        account_type: 'Level 1 Sponsor Bonus (Order Margin)',
        account_type_id: 'COMMISSION_MARGIN',
        transaction_amount: marginRupees,
        commission_rate: 5,
        commission_amount: level1Amount,
        level: 1,
        status: 'CREDITED',
        credited_at: now,
        failure_reason: null,
        notes: `Level 1 Sponsor (${sponsorId}) - 5% Margin Commission for Order ${orderNumber}`,
        createdAt: now,
        updatedAt: now,
        __v: 0,
      });
      breakdown.push({
        level: 1,
        role: 'Level 1 Sponsor',
        beneficiaryId: sponsorId,
        beneficiaryName: customer?.referralName,
        rate: 5,
        amount: level1Amount,
        commissionId: commId,
      });
      totalDistributed += level1Amount;
    }
  }

  // Vendor Margin Bonus (5%) — never credit the buyer themselves
  // If sponsor and vendor are the same entity (and not the buyer), both entries are created so they receive 5% two times (10% total).
  const vendorAmount = Number(((marginRupees * 5) / 100).toFixed(2));
  if (vendorAmount > 0 && vendorId) {
    let isSelfVendor = matchesAnyIdentifier(vendorId, buyerKeys);
    if (!isSelfVendor) {
      try {
        const vDoc = await ecashDb.collection('vendor_tbl').findOne(buildVendorQuery(vendorId));
        if (vDoc && setsOverlap(collectVendorIdentifiers(vDoc), buyerKeys)) {
          isSelfVendor = true;
        }
      } catch {}
    }

    if (isSelfVendor) {
      log.warn({ orderNumber, vendorId, sourceId }, '[COMMISSION] Skipping Vendor Bonus: beneficiary matches buyer');
      skippedBreakdown.push({
        level: 0,
        role: 'Vendor Bonus',
        beneficiaryId: vendorId,
        beneficiaryName: customer?.vendor_name || sourceName,
        beneficiaryType: 'vendor',
        userLevel: Number(customer?.level ?? 0),
        requiredLevel: 0,
        rate: 5,
        skippedAmount: vendorAmount,
        reason: 'Self-vendor commission is blocked for buyer',
      });
    } else {
      const commId = `COM-${Date.now()}-0-${Math.floor(1000 + Math.random() * 9000)}`;
      records.push({
        commission_id: commId,
        userId: vendorId,
        beneficiary_id: vendorId,
        beneficiary_name: customer?.vendor_name || '',
        beneficiary_type: 'MEMBER',
        source_id: sourceId,
        source_name: sourceName,
        source_type: 'CUSTOMER',
        transaction_id: orderNumber,
        transaction_date: now,
        account_type: 'Vendor Margin Bonus (Order Margin)',
        account_type_id: 'COMMISSION_MARGIN',
        transaction_amount: marginRupees,
        commission_rate: 5,
        commission_amount: vendorAmount,
        level: 0,
        status: 'CREDITED',
        credited_at: now,
        failure_reason: null,
        notes: `Vendor (${vendorId}) - 5% Margin Commission for Order ${orderNumber}`,
        createdAt: now,
        updatedAt: now,
        __v: 0,
      });
      breakdown.push({
        level: 0,
        role: 'Vendor Bonus',
        beneficiaryId: vendorId,
        beneficiaryName: customer?.vendor_name,
        rate: 5,
        amount: vendorAmount,
        commissionId: commId,
      });
      totalDistributed += vendorAmount;
    }
  }

  // Upline Referral Chain: Level 2 (5%) and Levels 3 to 20 (0.5% each)
  const uplineChain = await traceReferralChain(customer || {}, authDb, ecashDb, sponsorId);

  for (const member of uplineChain) {
    if (matchesAnyIdentifier(member.id, buyerKeys)) {
      log.warn({ orderNumber, beneficiaryId: member.id, level: member.level }, '[COMMISSION] Skipping upline member matching buyer');
      continue;
    }

    const levelNumber = member.level;
    const userLevel = member.userLevel;

    // Verify user's level matches the upline level number (e.g., Level 7 commission requires user level === 7)
    if (userLevel !== levelNumber) {
      const skippedRole =
        levelNumber === 2
          ? `Level 2 Sponsor (${member.type})`
          : `Level ${levelNumber} Network (${member.type})`;
      skippedBreakdown.push({
        level: levelNumber,
        role: skippedRole,
        beneficiaryId: member.id,
        beneficiaryName: member.name,
        beneficiaryType: member.type,
        userLevel,
        requiredLevel: levelNumber,
        rate: member.rate,
        skippedAmount: Number(((marginRupees * member.rate) / 100).toFixed(2)),
        reason: `User level (${userLevel}) did not match required level (${levelNumber})`,
      });
      log.info(
        {
          orderNumber,
          levelNumber,
          userLevel,
          beneficiaryId: member.id,
        },
        `[COMMISSION] Skipping Level ${levelNumber} and member ${member.id}: user level (${userLevel}) does not match required level (${levelNumber})`
      );
      continue;
    }

    const rate = member.rate;
    const levelAmount = Number(((marginRupees * rate) / 100).toFixed(2));

    if (levelAmount > 0) {
      const commId = `COM-${Date.now()}-${levelNumber}-${Math.floor(1000 + Math.random() * 9000)}`;
      const isLevel2 = levelNumber === 2;
      const accountType = isLevel2
        ? 'Level 2 Sponsor Bonus (Order Margin)'
        : `Level ${levelNumber} Network Bonus (Order Margin)`;
      const role = isLevel2
        ? `Level 2 Sponsor (${member.type})`
        : `Level ${levelNumber} Network (${member.type})`;
      const notes = isLevel2
        ? `Level 2 Sponsor (${member.id}) - 5% Margin Commission for Order ${orderNumber}`
        : `Level ${levelNumber} Network (${member.id}) - 0.5% Margin Commission for Order ${orderNumber}`;

      records.push({
        commission_id: commId,
        userId: member.id,
        beneficiary_id: member.id,
        beneficiary_name: member.name || '',
        beneficiary_type: member.type === 'vendor' ? 'MEMBER' : 'CUSTOMER',
        source_id: sourceId,
        source_name: sourceName,
        source_type: 'CUSTOMER',
        transaction_id: orderNumber,
        transaction_date: now,
        account_type: accountType,
        account_type_id: 'COMMISSION_MARGIN',
        transaction_amount: marginRupees,
        commission_rate: rate,
        commission_amount: levelAmount,
        level: levelNumber,
        status: 'CREDITED',
        credited_at: now,
        failure_reason: null,
        notes,
        createdAt: now,
        updatedAt: now,
        __v: 0,
      });

      breakdown.push({
        level: levelNumber,
        role,
        beneficiaryId: member.id,
        beneficiaryName: member.name,
        rate,
        amount: levelAmount,
        commissionId: commId,
        userLevel,
      });
      totalDistributed += levelAmount;
    }
  }

  // Double-check e-cash before bulk insert to guard against any edge condition
  const doubleCheck = await ecashDb.collection('commission_tbl').findOne({
    transaction_id: orderNumber,
    account_type_id: 'COMMISSION_MARGIN',
  });

  if (doubleCheck) {
    log.info({ orderNumber }, '[COMMISSION] Race-condition detected; records already exist in e-cash. Skipping insert.');
    return null;
  }

  if (records.length > 0) {
    await ecashDb.collection('commission_tbl').insertMany(records);
    insertedIntoCommissionTbl = true;

    // Pre-fetch all customer & vendor beneficiaries in 2 batch queries instead of N+1 roundtrips
    const custBenIds: string[] = [];
    const vendorBenIds: string[] = [];
    for (const rec of records) {
      const amountPaise = Math.round(Number(rec.commission_amount) * 100);
      const benId = String(rec.beneficiary_id || rec.userId || '').trim();
      if (!benId || amountPaise <= 0 || matchesAnyIdentifier(benId, buyerKeys)) continue;
      if (rec.beneficiary_type === 'CUSTOMER') custBenIds.push(benId);
      else if (rec.beneficiary_type === 'MEMBER') vendorBenIds.push(benId);
    }

    const custOrClauses = custBenIds.flatMap((id) => buildCustomerQuery(id).$or || []);
    const vendorOrClauses = vendorBenIds.flatMap((id) => buildVendorQuery(id).$or || []);

    const [prefetchedCustomers, prefetchedVendors] = await Promise.all([
      custOrClauses.length > 0
        ? authDb
            .collection('customers')
            .find({
              $or: custOrClauses,
              ...(buyerObjId ? { _id: { $ne: buyerObjId } } : {}),
            })
            .toArray()
            .catch(() => [])
        : Promise.resolve([]),
      vendorOrClauses.length > 0
        ? ecashDb
            .collection('vendor_tbl')
            .find({ $or: vendorOrClauses })
            .toArray()
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const custMap = new Map<string, any>();
    for (const cDoc of prefetchedCustomers) {
      for (const k of collectCustomerIdentifiers(cDoc)) {
        if (!custMap.has(k)) custMap.set(k, cDoc);
      }
    }
    const vendorMap = new Map<string, any>();
    for (const vDoc of prefetchedVendors) {
      for (const k of collectVendorIdentifiers(vDoc)) {
        if (!vendorMap.has(k)) vendorMap.set(k, vDoc);
      }
    }

    const lookupInMap = (map: Map<string, any>, id: string) => {
      const direct = map.get(id.toLowerCase());
      if (direct) return direct;
      for (const v of getSearchVariants(id).strings) {
        const hit = map.get(v.toLowerCase());
        if (hit) return hit;
      }
      return null;
    };

    const walletTxDocs: any[] = [];
    const vendorBulkOps: any[] = [];
    const customerCredits = new Map<string, { customerDoc: any; totalPaise: number; entries: any[] }>();

    // Credit beneficiaries: Customers receive customer wallet credit & transaction log; Vendors receive vendor wallet balance
    for (const rec of records) {
      try {
        const amountPaise = Math.round(Number(rec.commission_amount) * 100);
        const amountRupees = Number(rec.commission_amount);
        const benId = String(rec.beneficiary_id || rec.userId || '').trim();

        if (!benId || amountPaise <= 0) continue;

        if (matchesAnyIdentifier(benId, buyerKeys)) {
          log.warn({ orderNumber, benId, level: rec.level }, '[COMMISSION] Blocked wallet credit for buyer self-beneficiary');
          continue;
        }

        if (rec.beneficiary_type === 'CUSTOMER') {
          const customerDoc = lookupInMap(custMap, benId);
          if (customerDoc) {
            if (setsOverlap(collectCustomerIdentifiers(customerDoc), buyerKeys)) {
              log.warn(
                { orderNumber, benId, matchedCustomerId: customerDoc.customerId, level: rec.level },
                '[COMMISSION] Blocked customer wallet credit: resolved customer matches buyer',
              );
              continue;
            }
            const cidKey = String(customerDoc._id);
            const bucket = customerCredits.get(cidKey) || { customerDoc, totalPaise: 0, entries: [] };
            bucket.totalPaise += amountPaise;
            bucket.entries.push({ rec, amountPaise, amountRupees });
            customerCredits.set(cidKey, bucket);
          } else {
            log.warn({ benId, level: rec.level }, '[COMMISSION] Customer beneficiary not found in ornate_auth.customers');
          }
        } else if (rec.beneficiary_type === 'MEMBER') {
          const vendorDoc = lookupInMap(vendorMap, benId);
          if (vendorDoc) {
            if (setsOverlap(collectVendorIdentifiers(vendorDoc), buyerKeys)) {
              log.warn(
                { orderNumber, benId, vendorId: vendorDoc.Member_id || vendorDoc.member_id, level: rec.level },
                '[COMMISSION] Blocked vendor wallet credit: resolved vendor matches buyer',
              );
              continue;
            }
            vendorBulkOps.push({
              updateOne: {
                filter: { _id: vendorDoc._id },
                update: { $inc: { wallet_balance: amountRupees, commission_balance: amountRupees } },
              },
            });
          } else {
            log.warn({ benId, level: rec.level }, '[COMMISSION] Vendor beneficiary not found in e-cash.vendor_tbl');
          }
        }
      } catch (creditErr) {
        log.error({ creditErr, beneficiaryId: rec.beneficiary_id, record: rec }, 'Failed to prepare beneficiary credit');
      }
    }

    // Apply customer balance increments concurrently (grouped per customer _id) + batch insert wallettransactions + batch vendor bulkWrite
    await Promise.all([
      ...Array.from(customerCredits.values()).map(async ({ customerDoc, totalPaise, entries }) => {
        try {
          const updatedCust = await authDb.collection('customers').findOneAndUpdate(
            { _id: customerDoc._id },
            { $inc: { walletBalance: totalPaise } },
            { returnDocument: 'after' },
          );

          const finalBalancePaise =
            (updatedCust && (updatedCust.walletBalance ?? updatedCust.value?.walletBalance)) ??
            ((customerDoc.walletBalance || 0) + totalPaise);

          let runningBalancePaise = finalBalancePaise - totalPaise;
          for (const { rec, amountPaise, amountRupees } of entries) {
            runningBalancePaise += amountPaise;
            walletTxDocs.push({
              transactionId: `txn_comm_${rec.commission_id || Date.now()}`,
              userId: String(customerDoc._id),
              customerId: customerDoc.customerId || customerDoc.customer_id,
              type: 'credit',
              category: 'commission',
              amount: amountPaise,
              amountRupees,
              balanceAfter: runningBalancePaise,
              balanceAfterRupees: Number((runningBalancePaise / 100).toFixed(2)),
              status: 'success',
              referenceId: orderNumber,
              description: `Commission from Order #${orderNumber} (Level ${rec.level})`,
              metadata: {
                orderNumber,
                commissionId: rec.commission_id,
                level: rec.level,
                role: rec.account_type,
                rate: rec.commission_rate,
                sourceName,
                sourceId,
              },
              createdAt: now,
              updatedAt: now,
            });
          }
        } catch (creditErr) {
          log.error({ creditErr, customerId: customerDoc.customerId }, 'Failed to credit customer wallet');
        }
      }),
      vendorBulkOps.length > 0
        ? (() => {
            const vendorCol = ecashDb.collection('vendor_tbl');
            if (typeof vendorCol.bulkWrite === 'function') {
              return vendorCol
                .bulkWrite(vendorBulkOps, { ordered: false })
                .catch((err: any) => log.error({ err }, 'Failed to batch credit vendor wallets'));
            }
            return Promise.all(
              vendorBulkOps.map((op: any) => vendorCol.updateOne(op.updateOne.filter, op.updateOne.update)),
            ).catch((err: any) => log.error({ err }, 'Failed to credit vendor wallets'));
          })()
        : Promise.resolve(),
    ]);

    if (walletTxDocs.length > 0) {
      await authDb
        .collection('wallettransactions')
        .insertMany(walletTxDocs, { ordered: false })
        .catch((err: any) => log.error({ err }, 'Failed to batch insert wallettransactions'));
    }
  }

  // Update Order with full commission breakdown
  await Order.updateOne(
    { _id: lockedOrder._id },
    {
      $set: {
        commissionProcessed: true,
        commissionMargin: marginRupees,
        commissionTotal: Number(totalDistributed.toFixed(2)),
        commissionBreakdown: breakdown,
        commissionSkipped: skippedBreakdown,
      },
    },
  ).catch((err) => {
    log.warn({ err, orderId: lockedOrder._id }, 'Could not update order with commission summary');
  });
  // ---- DETAILED HUMAN-READABLE LOGGING ----
  console.log('\n' + '='.repeat(96));
  console.log(`[COMMISSION DISTRIBUTION SUCCESS] Order Number: ${orderNumber}`);
  console.log(`Customer: ${sourceName} (ID / Mobile: ${sourceId})`);
  console.log(`Order Margin Amount: ₹${marginRupees.toFixed(2)}`);
  console.log(`Total Commission Distributed: ₹${totalDistributed.toFixed(2)} across ${records.length} records`);
  console.log('-'.repeat(96));
  console.log(
    'Level'.padEnd(10) +
    'Role'.padEnd(28) +
    'Beneficiary ID'.padEnd(20) +
    'Rate'.padEnd(8) +
    'Amount (₹)'.padEnd(14) +
    'Notes'
  );
  console.log('-'.repeat(96));
  for (const item of breakdown) {
    const lvlStr = item.level === 0 ? 'Vendor' : `L${item.level}`;
    console.log(
      lvlStr.padEnd(10) +
      item.role.padEnd(28) +
      item.beneficiaryId.padEnd(20) +
      `${item.rate}%`.padEnd(8) +
      `₹${item.amount.toFixed(2)}`.padEnd(14) +
      (item.beneficiaryName ? `(${item.beneficiaryName})` : '')
    );
  }
  console.log('='.repeat(96) + '\n');

  log.info(
    {
      orderNumber,
      sourceId,
      sourceName,
      marginRupees,
      totalDistributed,
      recordsCount: records.length,
      breakdown,
    },
    '[COMMISSION DISTRIBUTION COMPLETE]',
  );

  return {
    orderNumber,
    marginRupees,
    totalCommissionsDistributed: Number(totalDistributed.toFixed(2)),
    recordsCount: records.length,
    breakdown,
    skipped: skippedBreakdown,
  };
  } catch (err) {
    if (!insertedIntoCommissionTbl) {
      await Order.updateOne({ _id: lockedOrder._id }, { $set: { commissionProcessed: false } }).catch(() => {});
    }
    throw err;
  }
}
