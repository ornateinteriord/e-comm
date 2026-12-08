import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { Order } from '../models/order.model.js';
import {
  getDb,
  buildCustomerQuery,
  buildVendorQuery,
  findCustomerForOrder,
  traceReferralChain,
  collectCustomerIdentifiers,
  collectVendorIdentifiers,
  matchesAnyIdentifier,
  setsOverlap,
} from '../utils/commission.js';
import { buildDateRangeCondition } from '../utils/date-filter.js';

export interface ProductPriceWaterfall {
  productId: string;
  sku: string;
  name: string;
  image?: string;
  sellerName?: string;
  quantity: number;
  mrpPaise: number;
  mrpRupees: number;
  baseSellingPricePaise: number;
  baseSellingPriceRupees: number;
  gstRate: number;
  gstAmountPerUnitPaise: number;
  gstAmountPerUnitRupees: number;
  unitSellingPricePaise: number;
  unitSellingPriceRupees: number;
  unitApplicablePricePaise: number;
  unitApplicablePriceRupees: number;
  discountPerUnitPaise: number;
  discountPerUnitRupees: number;
  lineTotalPaise: number;
  lineTotalRupees: number;
  inwardPricePaise: number;
  inwardPriceRupees: number;
  totalInwardCostPaise: number;
  totalInwardCostRupees: number;
  marginPerUnitPaise: number;
  marginPerUnitRupees: number;
  totalItemMarginPaise: number;
  totalItemMarginRupees: number;
  marginPercent: number;
  hasInwardPrice: boolean;
}

export type CommissionNodeStatus =
  | 'CREDITED'
  | 'SKIPPED'
  | 'PROJECTED_CREDIT'
  | 'PROJECTED_SKIP'
  | 'ZERO_MARGIN';

export interface CommissionTreeNode {
  slotKey: string;
  level: number; // 0 = Direct Vendor Bonus, 1 = Direct Referrer, 2..20 = Upline chain
  tierLabel: string; // e.g. 'Direct Vendor', 'Level 1 Sponsor', 'Level 2 Upline', 'Level 3 Network'
  category: 'direct_vendor' | 'direct_referrer' | 'upline';
  beneficiaryId: string;
  beneficiaryName: string;
  beneficiaryType: 'customer' | 'vendor';
  mobileNumber?: string;
  email?: string;
  rate: number;
  amount: number;
  potentialAmount: number;
  status: CommissionNodeStatus;
  userLevel: number | null;
  requiredLevel: number | null;
  levelMatched: boolean;
  reason: string;
  commissionId?: string;
  creditedAt?: string | Date | null;
  isSameAsDirectReferrer?: boolean;
}

function paiseToRupees(paise: number): number {
  return Number((Number(paise || 0) / 100).toFixed(2));
}

function getVendorCode(v: any, fallback: string): string {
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

function getVendorName(v: any, fallback = 'Vendor'): string {
  return String(
    v?.Name ||
      v?.name ||
      v?.firm_name ||
      v?.Firm_name ||
      v?.shop_name ||
      v?.Shop_name ||
      v?.business_name ||
      fallback,
  ).trim();
}

function getVendorMobile(v: any): string | undefined {
  const m = v?.mobileno || v?.MobileNo || v?.contactno || v?.ContactNo;
  return m ? String(m).trim() : undefined;
}

function getVendorEmail(v: any): string | undefined {
  const e = v?.email || v?.Email || v?.emailid || v?.EmailId || v?.email_id;
  return e ? String(e).trim() : undefined;
}

async function fetchProductsMap(orders: any[], productDb: any) {
  const byId = new Map<string, any>();
  const bySku = new Map<string, any>();
  if (!productDb || orders.length === 0) return { byId, bySku };

  const objIds: mongoose.Types.ObjectId[] = [];
  const skus = new Set<string>();

  for (const ord of orders) {
    for (const it of ord.items || []) {
      if (it.productId && mongoose.Types.ObjectId.isValid(String(it.productId))) {
        objIds.push(new mongoose.Types.ObjectId(String(it.productId)));
      }
      if (it.sku) skus.add(String(it.sku));
    }
  }

  const orConds: any[] = [];
  if (objIds.length > 0) orConds.push({ _id: { $in: objIds } });
  if (skus.size > 0) orConds.push({ sku: { $in: Array.from(skus) } });
  if (orConds.length === 0) return { byId, bySku };

  try {
    const docs = await productDb
      .collection('products')
      .find(
        { $or: orConds },
        { projection: { _id: 1, sku: 1, name: 1, pricing: 1, images: 1 } },
      )
      .toArray();
    for (const p of docs) {
      if (p._id) byId.set(String(p._id), p);
      if (p.sku) bySku.set(String(p.sku), p);
    }
  } catch {
    // ignore lookup issues
  }

  return { byId, bySku };
}

export function buildProductWaterfalls(
  items: any[],
  productMaps: { byId: Map<string, any>; bySku: Map<string, any> },
): { products: ProductPriceWaterfall[]; totalMarginPaise: number; totalMarginRupees: number } {
  let totalMarginPaise = 0;
  const products: ProductPriceWaterfall[] = [];

  for (const item of items || []) {
    const product =
      productMaps.byId.get(String(item.productId || '')) ||
      productMaps.bySku.get(String(item.sku || ''));

    const qty = Math.max(1, Number(item.quantity || 1));
    const unitApplicablePricePaise = Number(item.unitApplicablePrice || item.unitSellingPrice || 0);
    const unitSellingPricePaise = Number(
      item.unitSellingPrice || product?.pricing?.sellingPrice || unitApplicablePricePaise,
    );
    const mrpPaise = Number(
      item.unitMrp || product?.pricing?.mrp || Math.max(unitSellingPricePaise, unitApplicablePricePaise),
    );
    const gstRate = Number(item.taxRate ?? product?.pricing?.gstRate ?? 18);

    const baseSellingPricePaise =
      product?.pricing?.baseSellingPrice != null
        ? Number(product.pricing.baseSellingPrice)
        : Math.round((unitApplicablePricePaise * 100) / (100 + gstRate));

    const gstAmountPerUnitPaise =
      product?.pricing?.gstAmount != null && unitApplicablePricePaise === Number(product?.pricing?.sellingPrice)
        ? Number(product.pricing.gstAmount)
        : Math.max(0, unitApplicablePricePaise - baseSellingPricePaise);

    const discountPerUnitPaise = Math.max(0, mrpPaise - unitApplicablePricePaise);
    const lineTotalPaise = Number(item.lineTotal || unitApplicablePricePaise * qty);

    const hasInwardPrice =
      product?.pricing?.inwardPrice !== undefined && product?.pricing?.inwardPrice !== null;
    const inwardPricePaise = hasInwardPrice ? Number(product.pricing.inwardPrice) || 0 : 0;
    const totalInwardCostPaise = inwardPricePaise * qty;
    const marginPerUnitPaise = Math.max(0, unitApplicablePricePaise - inwardPricePaise);
    const totalItemMarginPaise = marginPerUnitPaise * qty;

    totalMarginPaise += totalItemMarginPaise;

    const image = item.image || product?.images?.[0]?.url || undefined;
    const marginPercent =
      unitApplicablePricePaise > 0
        ? Number(((marginPerUnitPaise / unitApplicablePricePaise) * 100).toFixed(1))
        : 0;

    products.push({
      productId: String(item.productId || ''),
      sku: String(item.sku || ''),
      name: String(item.name || product?.name || 'Product'),
      image,
      sellerName: item.sellerName || item.storeName || undefined,
      quantity: qty,
      mrpPaise,
      mrpRupees: paiseToRupees(mrpPaise),
      baseSellingPricePaise,
      baseSellingPriceRupees: paiseToRupees(baseSellingPricePaise),
      gstRate,
      gstAmountPerUnitPaise,
      gstAmountPerUnitRupees: paiseToRupees(gstAmountPerUnitPaise),
      unitSellingPricePaise,
      unitSellingPriceRupees: paiseToRupees(unitSellingPricePaise),
      unitApplicablePricePaise,
      unitApplicablePriceRupees: paiseToRupees(unitApplicablePricePaise),
      discountPerUnitPaise,
      discountPerUnitRupees: paiseToRupees(discountPerUnitPaise),
      lineTotalPaise,
      lineTotalRupees: paiseToRupees(lineTotalPaise),
      inwardPricePaise,
      inwardPriceRupees: paiseToRupees(inwardPricePaise),
      totalInwardCostPaise,
      totalInwardCostRupees: paiseToRupees(totalInwardCostPaise),
      marginPerUnitPaise,
      marginPerUnitRupees: paiseToRupees(marginPerUnitPaise),
      totalItemMarginPaise,
      totalItemMarginRupees: paiseToRupees(totalItemMarginPaise),
      marginPercent,
      hasInwardPrice,
    });
  }

  return {
    products,
    totalMarginPaise,
    totalMarginRupees: paiseToRupees(totalMarginPaise),
  };
}

// GET /api/v1/admin/orders/commissions-overview
export async function adminListCommissionsOverview(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20)));
    const search = req.query.search ? String(req.query.search).trim() : '';
    const statusFilter = req.query.status ? String(req.query.status).trim() : 'all';
    const sortParam = req.query.sort ? String(req.query.sort).trim() : 'newest';
    const dateRange = buildDateRangeCondition(req.query.dateFrom, req.query.dateTo);

    const authDb = getDb('ornate_auth');
    const productDb = getDb('ornate_products');
    const ecashDb = getDb('e-cash');

    const filterParts: any[] = [];
    if (dateRange) {
      filterParts.push({ createdAt: dateRange });
    }
    if (statusFilter === 'processed') {
      filterParts.push({ commissionProcessed: true, commissionTotal: { $gt: 0 } });
    } else if (statusFilter === 'paid_pending') {
      filterParts.push({ paymentStatus: 'paid', commissionProcessed: { $ne: true } });
    } else if (statusFilter === 'unpaid') {
      filterParts.push({ paymentStatus: { $ne: 'paid' } });
    } else if (statusFilter === 'zero_margin') {
      filterParts.push({ commissionProcessed: true, commissionTotal: { $lte: 0 } });
    }

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const searchOr: any[] = [
        { orderNumber: { $regex: escaped, $options: 'i' } },
        { customerName: { $regex: escaped, $options: 'i' } },
        { customerEmail: { $regex: escaped, $options: 'i' } },
        { userId: { $regex: escaped, $options: 'i' } },
        { 'shippingAddress.phone': { $regex: escaped, $options: 'i' } },
        { 'billingAddress.phone': { $regex: escaped, $options: 'i' } },
        { 'items.name': { $regex: escaped, $options: 'i' } },
        { 'items.sku': { $regex: escaped, $options: 'i' } },
        { 'commissionBreakdown.beneficiaryId': { $regex: escaped, $options: 'i' } },
        { 'commissionBreakdown.beneficiaryName': { $regex: escaped, $options: 'i' } },
      ];

      // Also resolve matching customer IDs / mobile numbers from ornate_auth.customers
      if (authDb) {
        try {
          const matchedCusts = await authDb
            .collection('customers')
            .find(
              {
                $or: [
                  { customerId: { $regex: escaped, $options: 'i' } },
                  { customer_id: { $regex: escaped, $options: 'i' } },
                  { mobileNumber: { $regex: escaped, $options: 'i' } },
                  { phone: { $regex: escaped, $options: 'i' } },
                  { email: { $regex: escaped, $options: 'i' } },
                  { fullName: { $regex: escaped, $options: 'i' } },
                ],
              },
              { projection: { _id: 1, userId: 1, customerId: 1, email: 1 } },
            )
            .limit(50)
            .toArray();
          if (matchedCusts.length > 0) {
            const custIds = matchedCusts.flatMap((c: any) =>
              [String(c._id), c.userId, c.customerId].filter(Boolean),
            );
            const emails = matchedCusts.map((c: any) => c.email).filter(Boolean);
            if (custIds.length > 0) searchOr.push({ userId: { $in: custIds } });
            if (emails.length > 0) searchOr.push({ customerEmail: { $in: emails } });
          }
        } catch {
          // ignore
        }
      }

      filterParts.push({ $or: searchOr });
    }

    const queryFilter =
      filterParts.length > 1
        ? { $and: filterParts }
        : filterParts.length === 1
        ? filterParts[0]
        : {};

    const sortSpec: Record<string, 1 | -1> =
      sortParam === 'oldest'
        ? { createdAt: 1, _id: 1 }
        : sortParam === 'amount_desc'
        ? { 'pricing.grandTotal': -1, createdAt: -1 }
        : sortParam === 'commission_desc'
        ? { commissionTotal: -1, createdAt: -1 }
        : { createdAt: -1, _id: -1 };

    const [
      orders,
      total,
      totalOrdersAll,
      processedOrdersCount,
      paidOrdersCount,
      salesAgg,
      commAgg,
    ] = await Promise.all([
      Order.find(queryFilter)
        .select('-statusHistory -shadowfaxDetails.rawResponse -deliveryDetails.trackingHistory')
        .sort(sortSpec)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Order.countDocuments(queryFilter),
      Order.countDocuments({}),
      Order.countDocuments({ commissionProcessed: true, commissionTotal: { $gt: 0 } }),
      Order.countDocuments({ paymentStatus: 'paid' }),
      Order.aggregate([
        { $match: { paymentStatus: 'paid' } },
        { $group: { _id: null, totalSalesPaise: { $sum: '$pricing.grandTotal' } } },
      ]),
      ecashDb
        ? ecashDb
            .collection('commission_tbl')
            .aggregate([
              { $match: { account_type_id: 'COMMISSION_MARGIN' } },
              {
                $group: {
                  _id: null,
                  totalAmount: { $sum: '$commission_amount' },
                  totalRecords: { $sum: 1 },
                },
              },
            ])
            .toArray()
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const orderNumbers = orders.map((o: any) => o.orderNumber).filter(Boolean);

    // Pre-build batch customer query across all orders on this page (eliminates N+1 per-order findOne)
    const custOrConditions: any[] = [];
    const custObjIds: mongoose.Types.ObjectId[] = [];
    const custLookupStrings = new Set<string>();
    for (const o of orders as any[]) {
      const uid = String(o.userId || '').trim();
      if (uid && uid !== 'guest_user') {
        if (mongoose.Types.ObjectId.isValid(uid)) {
          custObjIds.push(new mongoose.Types.ObjectId(uid));
        }
        custLookupStrings.add(uid);
      }
      const email = String(o.customerEmail || '').trim();
      if (email) custLookupStrings.add(email);
    }
    if (custObjIds.length > 0) {
      custOrConditions.push({ _id: { $in: custObjIds } });
    }
    for (const val of custLookupStrings) {
      const q = buildCustomerQuery(val);
      if (Array.isArray(q.$or)) custOrConditions.push(...q.$or);
    }

    const [productMaps, commDocs, prefetchedCustomers] = await Promise.all([
      fetchProductsMap(orders, productDb),
      ecashDb && orderNumbers.length > 0
        ? ecashDb
            .collection('commission_tbl')
            .find(
              {
                transaction_id: { $in: orderNumbers },
                account_type_id: 'COMMISSION_MARGIN',
              },
              { projection: { transaction_id: 1, commission_amount: 1 } },
            )
            .toArray()
            .catch(() => [])
        : Promise.resolve([]),
      authDb && custOrConditions.length > 0
        ? authDb
            .collection('customers')
            .find(
              { $or: custOrConditions },
              {
                projection: {
                  _id: 1,
                  userId: 1,
                  customerId: 1,
                  customer_id: 1,
                  name: 1,
                  fullName: 1,
                  email: 1,
                  mobileNumber: 1,
                  phone: 1,
                  level: 1,
                  token: 1,
                  referralCode: 1,
                  referralName: 1,
                  referralType: 1,
                  vendor_id: 1,
                  vendor_name: 1,
                },
              },
            )
            .toArray()
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const customerByOrderKey = new Map<string, any>();
    for (const c of prefetchedCustomers as any[]) {
      if (c._id) customerByOrderKey.set(String(c._id).toLowerCase(), c);
      for (const k of collectCustomerIdentifiers(c)) {
        if (!customerByOrderKey.has(k)) customerByOrderKey.set(k, c);
      }
    }

    const resolveCachedCustomerForOrder = (order: any) => {
      const uid = String(order.userId || '').trim().toLowerCase();
      if (uid && uid !== 'guest_user' && customerByOrderKey.has(uid)) {
        return customerByOrderKey.get(uid);
      }
      const email = String(order.customerEmail || '').trim().toLowerCase();
      if (email && customerByOrderKey.has(email)) {
        return customerByOrderKey.get(email);
      }
      return null;
    };

    const commsByOrderNumber = new Map<string, any[]>();
    for (const c of commDocs) {
      const key = String(c.transaction_id || '');
      const list = commsByOrderNumber.get(key) || [];
      list.push(c);
      commsByOrderNumber.set(key, list);
    }

    const items = orders.map((order: any) => {
      const { products, totalMarginRupees } = buildProductWaterfalls(order.items || [], productMaps);
      const orderComms = commsByOrderNumber.get(String(order.orderNumber)) || [];
      const customer = resolveCachedCustomerForOrder(order);

        const effectiveMarginRupees =
          order.commissionProcessed && Number(order.commissionMargin || 0) > 0
            ? Number(order.commissionMargin)
            : totalMarginRupees;

        const totalDistributedFromTbl = orderComms.reduce(
          (sum, c) => sum + Number(c.commission_amount || 0),
          0,
        );
        const totalDistributedRupees =
          orderComms.length > 0
            ? Number(totalDistributedFromTbl.toFixed(2))
            : Number(order.commissionTotal || 0);

        return {
          id: String(order._id),
          orderNumber: order.orderNumber,
          createdAt: order.createdAt,
          paymentStatus: order.paymentStatus,
          fulfilmentStatus: order.fulfilmentStatus,
          paymentMethod: order.paymentMethod || 'Gateway',
          commissionProcessed: Boolean(order.commissionProcessed),
          customer: {
            id: customer ? String(customer._id) : order.userId,
            customerId: customer?.customerId || customer?.customer_id || order.userId,
            name: customer?.fullName || customer?.name || order.customerName || 'Customer',
            email: customer?.email || order.customerEmail || '',
            mobileNumber:
              customer?.mobileNumber ||
              customer?.phone ||
              order.shippingAddress?.phone ||
              null,
            level: customer ? Number(customer.level ?? 0) : null,
            token: customer ? Number(customer.token ?? 0) : null,
            referralCode: customer?.referralCode || null,
            referralName: customer?.referralName || null,
            referralType: customer?.referralType || null,
            vendorId: customer?.vendor_id || null,
            vendorName: customer?.vendor_name || null,
          },
          pricing: {
            subtotalRupees: paiseToRupees(order.pricing?.subtotal || 0),
            couponDiscountRupees: paiseToRupees(order.pricing?.couponDiscount || 0),
            shippingChargeRupees: paiseToRupees(order.pricing?.shippingCharge || 0),
            taxRupees: paiseToRupees(order.pricing?.tax || 0),
            grandTotalRupees: paiseToRupees(order.pricing?.grandTotal || 0),
            walletAmountPaidRupees: paiseToRupees(order.pricing?.walletAmountPaid || 0),
            gatewayAmountRupees: paiseToRupees(
              order.pricing?.gatewayAmount ??
                Math.max(0, (order.pricing?.grandTotal || 0) - (order.pricing?.walletAmountPaid || 0)),
            ),
          },
          items: products,
          marginRupees: effectiveMarginRupees,
          totalDistributedRupees,
          creditedCount:
            orderComms.length > 0
              ? orderComms.length
              : Array.isArray(order.commissionBreakdown)
              ? order.commissionBreakdown.length
              : 0,
          skippedCount: Array.isArray(order.commissionSkipped)
            ? order.commissionSkipped.length
            : null,
        };
      });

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
        summary: {
          totalOrders: totalOrdersAll,
          processedOrdersCount,
          paidOrdersCount,
          totalSalesRupees: paiseToRupees(salesAgg[0]?.totalSalesPaise || 0),
          totalCreditedCommissionRupees: Number((commAgg[0]?.totalAmount || 0).toFixed(2)),
          totalCreditedRecords: Number(commAgg[0]?.totalRecords || 0),
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/v1/admin/orders/commissions-overview/:id/tree
export async function adminGetCommissionOverviewTree(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawId = Array.isArray(req.params.id) ? req.params.id[0] : String(req.params.id || '').trim();
    if (!rawId) {
      res.status(400).json({ success: false, error: { code: 'INVALID_ID', message: 'Order ID is required.' } });
      return;
    }

    const isObjId = mongoose.Types.ObjectId.isValid(rawId);
    const order = await Order.findOne(
      isObjId ? { $or: [{ _id: rawId }, { orderNumber: rawId }] } : { orderNumber: rawId },
    ).lean();

    if (!order) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Order not found.' } });
      return;
    }

    const authDb = getDb('ornate_auth');
    const productDb = getDb('ornate_products');
    const ecashDb = getDb('e-cash');

    const [productMaps, customer, commDocs] = await Promise.all([
      fetchProductsMap([order], productDb),
      authDb ? findCustomerForOrder(order, authDb) : Promise.resolve(null),
      ecashDb
        ? ecashDb
            .collection('commission_tbl')
            .find({
              transaction_id: order.orderNumber,
              account_type_id: 'COMMISSION_MARGIN',
            })
            .sort({ level: 1, createdAt: 1 })
            .toArray()
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const { products, totalMarginRupees } = buildProductWaterfalls(order.items || [], productMaps);

    const effectiveMarginRupees =
      order.commissionProcessed && Number(order.commissionMargin || 0) > 0
        ? Number(order.commissionMargin)
        : totalMarginRupees;

    // Helper caches to resolve full member/vendor profile details
    const custProfileCache = new Map<string, any | null>();
    const vendorProfileCache = new Map<string, any | null>();

    const lookupCustomer = async (id: string) => {
      const k = id.trim().toLowerCase();
      if (!k || !authDb) return null;
      if (custProfileCache.has(k)) return custProfileCache.get(k) ?? null;
      try {
        const doc = await authDb.collection('customers').findOne(buildCustomerQuery(id));
        custProfileCache.set(k, doc || null);
        return doc || null;
      } catch {
        custProfileCache.set(k, null);
        return null;
      }
    };

    const lookupVendor = async (id: string) => {
      const k = id.trim().toLowerCase();
      if (!k || !ecashDb) return null;
      if (vendorProfileCache.has(k)) return vendorProfileCache.get(k) ?? null;
      try {
        const doc = await ecashDb.collection('vendor_tbl').findOne(buildVendorQuery(id));
        vendorProfileCache.set(k, doc || null);
        return doc || null;
      } catch {
        vendorProfileCache.set(k, null);
        return null;
      }
    };

    const rawOrderUserId = String(order.userId || '').trim();
    const buyerKeys = collectCustomerIdentifiers(customer, [
      rawOrderUserId && rawOrderUserId !== 'guest_user' ? rawOrderUserId : '',
      order.customerEmail,
    ]);

    const sponsorId = customer?.referralCode || customer?.vendor_id || null;
    const vendorId = customer?.vendor_id || customer?.referralCode || null;
    const isSameSponsorAndVendor = Boolean(
      sponsorId && vendorId && String(sponsorId).trim().toLowerCase() === String(vendorId).trim().toLowerCase(),
    );

    const isProcessed = Boolean(order.commissionProcessed);
    const hasMargin = effectiveMarginRupees > 0;

    // Index actual credited records by level (Level 0 = Vendor Bonus, Level 1 = Direct Sponsor, Level 2..20 = Upline)
    const commByLevel = new Map<number, any>();
    const usedCommIds = new Set<string>();
    for (const rec of commDocs) {
      const lvl = Number(rec.level);
      if (!commByLevel.has(lvl)) {
        commByLevel.set(lvl, rec);
      }
    }

    const savedBreakdownByLevel = new Map<number, any>();
    for (const b of order.commissionBreakdown || []) {
      savedBreakdownByLevel.set(Number(b.level), b);
    }

    const savedSkippedByLevel = new Map<number, any>();
    for (const s of (order as any).commissionSkipped || []) {
      savedSkippedByLevel.set(Number(s.level), s);
    }

    const nodes: CommissionTreeNode[] = [];

    // 1 & 2. Pre-fetch Direct Referrer, Direct Vendor, and Upline Chain in parallel
    const isVendorSponsor = customer?.referralType === 'vendor';
    const [sponsorCust, sponsorVendorFromLookup, directVendorDoc, uplineChain] = await Promise.all([
      sponsorId && !isVendorSponsor ? lookupCustomer(String(sponsorId)) : Promise.resolve(null),
      sponsorId && isVendorSponsor ? lookupVendor(String(sponsorId)) : Promise.resolve(null),
      vendorId ? lookupVendor(String(vendorId)) : Promise.resolve(null),
      customer && (sponsorId || vendorId)
        ? traceReferralChain(customer, authDb, ecashDb, sponsorId)
        : Promise.resolve([]),
    ]);

    // 1. Direct Referrer (Level 1 — 5%)
    if (sponsorId) {
      const commRec = commByLevel.get(1);
      if (commRec) usedCommIds.add(String(commRec.commission_id || commRec._id));

      const sponsorVendor =
        sponsorVendorFromLookup || (!sponsorCust ? await lookupVendor(String(sponsorId)) : null);
      const isSelfSponsor =
        matchesAnyIdentifier(String(sponsorId), buyerKeys) ||
        Boolean(sponsorCust && setsOverlap(collectCustomerIdentifiers(sponsorCust), buyerKeys)) ||
        Boolean(sponsorVendor && setsOverlap(collectVendorIdentifiers(sponsorVendor), buyerKeys));

      const resolvedType: 'customer' | 'vendor' =
        commRec?.beneficiary_type === 'MEMBER' || sponsorVendor ? 'vendor' : 'customer';
      const resolvedName =
        commRec?.beneficiary_name ||
        customer?.referralName ||
        (sponsorCust ? sponsorCust.fullName || sponsorCust.name : undefined) ||
        (sponsorVendor ? getVendorName(sponsorVendor) : undefined) ||
        'Direct Referrer';

      const potentialAmt = Number(((effectiveMarginRupees * 5) / 100).toFixed(2));
      const status: CommissionNodeStatus = commRec
        ? 'CREDITED'
        : !hasMargin
        ? 'ZERO_MARGIN'
        : isSelfSponsor || isProcessed
        ? 'SKIPPED'
        : 'PROJECTED_CREDIT';

      nodes.push({
        slotKey: 'level-1',
        level: 1,
        tierLabel: 'Direct Referrer (Level 1)',
        category: 'direct_referrer',
        beneficiaryId: commRec?.beneficiary_id || String(sponsorId),
        beneficiaryName: resolvedName,
        beneficiaryType: resolvedType,
        mobileNumber: sponsorCust ? sponsorCust.mobileNumber || sponsorCust.phone : getVendorMobile(sponsorVendor),
        email: sponsorCust ? sponsorCust.email : getVendorEmail(sponsorVendor),
        rate: commRec ? Number(commRec.commission_rate) : 5,
        amount: commRec ? Number(commRec.commission_amount) : status === 'PROJECTED_CREDIT' ? potentialAmt : 0,
        potentialAmount: potentialAmt,
        status,
        userLevel: sponsorCust ? Number(sponsorCust.level ?? 0) : null,
        requiredLevel: null,
        levelMatched: !isSelfSponsor,
        reason:
          status === 'ZERO_MARGIN'
            ? 'Direct Referrer (5% rule), but order net margin is ₹0'
            : isSelfSponsor && !commRec
            ? 'Skipped: Self-referral commission is blocked for buyer'
            : `Direct Referrer of ${customer?.fullName || customer?.name || order.customerName} — unconditional 5% Level 1 Sponsor bonus on net margin`,
        commissionId: commRec?.commission_id,
        creditedAt: commRec?.credited_at || commRec?.createdAt || null,
        isSameAsDirectReferrer: true,
      });
    }

    // 2. Direct Vendor Bonus (Level 0 — 5%)
    if (vendorId) {
      const commRec = commByLevel.get(0);
      if (commRec) usedCommIds.add(String(commRec.commission_id || commRec._id));

      const vendorDoc = directVendorDoc || (await lookupVendor(String(vendorId)));
      const isSelfVendor =
        matchesAnyIdentifier(String(vendorId), buyerKeys) ||
        Boolean(vendorDoc && setsOverlap(collectVendorIdentifiers(vendorDoc), buyerKeys));
      const resolvedId = commRec?.beneficiary_id || (vendorDoc ? getVendorCode(vendorDoc, String(vendorId)) : String(vendorId));
      const resolvedName =
        commRec?.beneficiary_name ||
        customer?.vendor_name ||
        (vendorDoc ? getVendorName(vendorDoc) : 'Direct Vendor');

      const potentialAmt = Number(((effectiveMarginRupees * 5) / 100).toFixed(2));
      const status: CommissionNodeStatus = commRec
        ? 'CREDITED'
        : !hasMargin
        ? 'ZERO_MARGIN'
        : isSelfVendor || isProcessed
        ? 'SKIPPED'
        : 'PROJECTED_CREDIT';

      nodes.push({
        slotKey: 'level-0-vendor',
        level: 0,
        tierLabel: 'Direct Vendor Bonus',
        category: 'direct_vendor',
        beneficiaryId: resolvedId,
        beneficiaryName: resolvedName,
        beneficiaryType: 'vendor',
        mobileNumber: getVendorMobile(vendorDoc),
        email: getVendorEmail(vendorDoc),
        rate: commRec ? Number(commRec.commission_rate) : 5,
        amount: commRec ? Number(commRec.commission_amount) : status === 'PROJECTED_CREDIT' ? potentialAmt : 0,
        potentialAmount: potentialAmt,
        status,
        userLevel: vendorDoc?.level != null ? Number(vendorDoc.level) : null,
        requiredLevel: null,
        levelMatched: !isSelfVendor,
        reason:
          status === 'ZERO_MARGIN'
            ? 'Direct Vendor Bonus (5% rule), but order net margin is ₹0'
            : isSelfVendor && !commRec
            ? 'Skipped: Self-vendor commission is blocked for buyer'
            : isSameSponsorAndVendor
            ? 'Direct Vendor attributed to buyer — earns 5% Vendor Bonus in addition to Level 1 Sponsor 5% (10% combined)'
            : 'Direct Vendor attributed to buyer — unconditional 5% Vendor Margin Bonus',
        commissionId: commRec?.commission_id,
        creditedAt: commRec?.credited_at || commRec?.createdAt || null,
        isSameAsDirectReferrer: isSameSponsorAndVendor,
      });
    }

    // 3. Upline Chain (Level 2 at 5%, Levels 3..20 at 0.5% — gated by userLevel === requiredLevel)
    // Batch-preload all upline member profiles in at most 2 queries instead of 1 query per hop
    const uplineCustIds = uplineChain
      .filter((m) => m.type === 'customer' && !custProfileCache.has(m.id.trim().toLowerCase()))
      .map((m) => m.id);
    const uplineVendorIds = uplineChain
      .filter((m) => m.type !== 'customer' && !vendorProfileCache.has(m.id.trim().toLowerCase()))
      .map((m) => m.id);

    const uplineCustOr = uplineCustIds.flatMap((id) => buildCustomerQuery(id).$or || []);
    const uplineVendorOr = uplineVendorIds.flatMap((id) => buildVendorQuery(id).$or || []);

    const [uplineCustDocs, uplineVendorDocs] = await Promise.all([
      authDb && uplineCustOr.length > 0
        ? authDb.collection('customers').find({ $or: uplineCustOr }).toArray().catch(() => [])
        : Promise.resolve([]),
      ecashDb && uplineVendorOr.length > 0
        ? ecashDb.collection('vendor_tbl').find({ $or: uplineVendorOr }).toArray().catch(() => [])
        : Promise.resolve([]),
    ]);

    for (const cDoc of uplineCustDocs as any[]) {
      for (const ck of collectCustomerIdentifiers(cDoc)) {
        if (!custProfileCache.has(ck)) custProfileCache.set(ck, cDoc);
      }
    }
    for (const vDoc of uplineVendorDocs as any[]) {
      for (const vk of collectVendorIdentifiers(vDoc)) {
        if (!vendorProfileCache.has(vk)) vendorProfileCache.set(vk, vDoc);
      }
    }

    for (const member of uplineChain) {
      const reqLevel = member.level;
      const commRec = commByLevel.get(reqLevel);
      if (commRec) usedCommIds.add(String(commRec.commission_id || commRec._id));

      const savedBreak = savedBreakdownByLevel.get(reqLevel);
      const savedSkip = savedSkippedByLevel.get(reqLevel);

      const profileDoc =
        member.type === 'customer'
          ? await lookupCustomer(member.id)
          : await lookupVendor(member.id);

      const liveUserLevel = member.userLevel;
      const effectiveUserLevel = commRec
        ? Number(savedBreak?.userLevel ?? reqLevel)
        : savedSkip?.userLevel != null
        ? Number(savedSkip.userLevel)
        : liveUserLevel;

      const potentialAmt = Number(((effectiveMarginRupees * member.rate) / 100).toFixed(2));
      const isLevel2 = reqLevel === 2;
      const tierLabel = isLevel2 ? `Level 2 Upline Sponsor` : `Level ${reqLevel} Network`;

      let status: CommissionNodeStatus;
      let reason: string;
      let amount = 0;

      if (!hasMargin) {
        status = 'ZERO_MARGIN';
        reason = `Upline Level ${reqLevel} (${member.rate}%), skipped because order margin is ₹0`;
      } else if (commRec) {
        status = 'CREDITED';
        amount = Number(commRec.commission_amount);
        reason = isLevel2
          ? `Level 2 Upline Sponsor (5%): Member's level (${effectiveUserLevel}) matched required Level 2`
          : `Level ${reqLevel} Network Upline (0.5%): Member's level (${effectiveUserLevel}) matched required Level ${reqLevel}`;
      } else if (isProcessed) {
        status = 'SKIPPED';
        if (savedSkip?.reason) {
          reason = `Skipped: ${savedSkip.reason}`;
        } else if (effectiveUserLevel !== reqLevel) {
          reason = `Skipped because member level (Level ${effectiveUserLevel}) did not match required upline level (Level ${reqLevel})`;
        } else {
          reason = `Skipped at time of commission settlement (required Level ${reqLevel}; current live level is ${liveUserLevel})`;
        }
      } else {
        if (liveUserLevel === reqLevel) {
          status = 'PROJECTED_CREDIT';
          amount = potentialAmt;
          reason = `Eligible upon payment: Member level (${liveUserLevel}) matches required Level ${reqLevel} (${member.rate}%)`;
        } else {
          status = 'PROJECTED_SKIP';
          reason = `Will skip upon payment: Member level (Level ${liveUserLevel}) does not match required Level ${reqLevel}`;
        }
      }

      nodes.push({
        slotKey: `level-${reqLevel}-${member.id}`,
        level: reqLevel,
        tierLabel,
        category: 'upline',
        beneficiaryId: commRec?.beneficiary_id || member.id,
        beneficiaryName:
          commRec?.beneficiary_name ||
          (member.type === 'customer'
            ? profileDoc?.fullName || profileDoc?.name || member.name
            : getVendorName(profileDoc, member.name)) ||
          'Member',
        beneficiaryType: member.type,
        mobileNumber:
          member.type === 'customer'
            ? profileDoc?.mobileNumber || profileDoc?.phone
            : getVendorMobile(profileDoc),
        email: member.type === 'customer' ? profileDoc?.email : getVendorEmail(profileDoc),
        rate: commRec ? Number(commRec.commission_rate) : member.rate,
        amount,
        potentialAmount: potentialAmt,
        status,
        userLevel: effectiveUserLevel,
        requiredLevel: reqLevel,
        levelMatched: status === 'CREDITED' || status === 'PROJECTED_CREDIT',
        reason,
        commissionId: commRec?.commission_id,
        creditedAt: commRec?.credited_at || commRec?.createdAt || null,
      });
    }

    // 4. Defensive check: merge any historical commission_tbl records that weren't in traced slots
    for (const rec of commDocs) {
      const key = String(rec.commission_id || rec._id);
      if (usedCommIds.has(key)) continue;
      const lvl = Number(rec.level ?? 0);
      nodes.push({
        slotKey: `extra-${key}`,
        level: lvl,
        tierLabel: lvl === 0 ? 'Direct Vendor Bonus' : lvl === 1 ? 'Direct Referrer (Level 1)' : `Level ${lvl} Network`,
        category: lvl === 0 ? 'direct_vendor' : lvl === 1 ? 'direct_referrer' : 'upline',
        beneficiaryId: String(rec.beneficiary_id || rec.userId || ''),
        beneficiaryName: String(rec.beneficiary_name || 'Beneficiary'),
        beneficiaryType: rec.beneficiary_type === 'MEMBER' ? 'vendor' : 'customer',
        rate: Number(rec.commission_rate || 0),
        amount: Number(rec.commission_amount || 0),
        potentialAmount: Number(rec.commission_amount || 0),
        status: 'CREDITED',
        userLevel: lvl >= 2 ? lvl : null,
        requiredLevel: lvl >= 2 ? lvl : null,
        levelMatched: true,
        reason: String(rec.notes || rec.account_type || 'Recorded in commission ledger'),
        commissionId: rec.commission_id,
        creditedAt: rec.credited_at || rec.createdAt || null,
      });
    }

    const creditedNodes = nodes.filter((n) => n.status === 'CREDITED' || n.status === 'PROJECTED_CREDIT');
    const skippedNodes = nodes.filter((n) => n.status === 'SKIPPED' || n.status === 'PROJECTED_SKIP');

    const totalCreditedRupees = Number(
      creditedNodes.reduce((sum, n) => sum + Number(n.amount || 0), 0).toFixed(2),
    );
    const totalSkippedRupees = Number(
      skippedNodes.reduce((sum, n) => sum + Number(n.potentialAmount || 0), 0).toFixed(2),
    );
    const platformRetainedRupees = Number(
      Math.max(0, effectiveMarginRupees - totalCreditedRupees).toFixed(2),
    );

    res.json({
      success: true,
      data: {
        order: {
          id: String(order._id),
          orderNumber: order.orderNumber,
          createdAt: order.createdAt,
          paymentStatus: order.paymentStatus,
          fulfilmentStatus: order.fulfilmentStatus,
          paymentMethod: order.paymentMethod || 'Gateway',
          commissionProcessed: isProcessed,
          pricing: {
            subtotalRupees: paiseToRupees(order.pricing?.subtotal || 0),
            couponDiscountRupees: paiseToRupees(order.pricing?.couponDiscount || 0),
            shippingChargeRupees: paiseToRupees(order.pricing?.shippingCharge || 0),
            taxRupees: paiseToRupees(order.pricing?.tax || 0),
            grandTotalRupees: paiseToRupees(order.pricing?.grandTotal || 0),
            walletAmountPaidRupees: paiseToRupees(order.pricing?.walletAmountPaid || 0),
            gatewayAmountRupees: paiseToRupees(
              order.pricing?.gatewayAmount ??
                Math.max(0, (order.pricing?.grandTotal || 0) - (order.pricing?.walletAmountPaid || 0)),
            ),
          },
        },
        customer: customer
          ? {
              id: String(customer._id),
              customerId: customer.customerId || customer.customer_id || String(customer._id),
              name: customer.fullName || customer.name || order.customerName,
              email: customer.email || order.customerEmail,
              mobileNumber: customer.mobileNumber || customer.phone || order.shippingAddress?.phone,
              level: Number(customer.level ?? 0),
              token: Number(customer.token ?? 0),
              referralCode: customer.referralCode || null,
              referralName: customer.referralName || null,
              referralType: customer.referralType || null,
              vendorId: customer.vendor_id || null,
              vendorName: customer.vendor_name || null,
            }
          : {
              id: order.userId,
              customerId: order.userId,
              name: order.customerName || 'Guest Customer',
              email: order.customerEmail,
              mobileNumber: order.shippingAddress?.phone || null,
              level: null,
              token: null,
              referralCode: null,
              referralName: null,
              referralType: null,
              vendorId: null,
              vendorName: null,
            },
        products,
        marginSummary: {
          marginRupees: effectiveMarginRupees,
          totalCreditedRupees,
          totalSkippedRupees,
          platformRetainedRupees,
          creditedCount: creditedNodes.length,
          skippedCount: skippedNodes.length,
          distributionPercent:
            effectiveMarginRupees > 0
              ? Number(((totalCreditedRupees / effectiveMarginRupees) * 100).toFixed(1))
              : 0,
        },
        nodes,
      },
    });
  } catch (err) {
    next(err);
  }
}

