import mongoose, { Schema, Document } from 'mongoose';
import type {
  PaymentStatus,
  FulfilmentStatus,
  OrderAddress,
  OrderPricing,
  OrderItem,
  StatusHistoryEntry,
  SellerAcceptanceStatus,
  ShadowfaxDetails,
  OrderDeliveryDetails,
} from '@ornate/types';
import { ITEM_STATUSES, ORDER_FULFILMENT_STATUSES, PAYMENT_STATUSES } from '../domain/order-lifecycle.js';

export interface IOrder extends Document {
  orderNumber: string;
  userId: string;
  customerEmail: string;
  customerName: string;
  shippingAddress: OrderAddress;
  billingAddress: OrderAddress;
  items: OrderItem[];
  pricing: OrderPricing;
  couponCode?: string | null;
  paymentStatus: PaymentStatus;
  fulfilmentStatus: FulfilmentStatus;
  sellerAcceptanceStatus?: SellerAcceptanceStatus;
  sellerRejectionReason?: string;
  sellerAcceptedAt?: Date;
  sellerRejectedAt?: Date;
  shadowfaxDetails?: ShadowfaxDetails;
  deliveryDetails?: OrderDeliveryDetails;
  paymentMethod?: string;
  paymentReference?: string;
  cashfreeOrderId?: string;
  gatewayOrderId?: string;
  invoiceId?: string | null;
  trackingNumber?: string;
  shippingProvider?: string;
  statusHistory: StatusHistoryEntry[];
  notes?: string;
  commissionProcessed?: boolean;
  commissionMargin?: number;
  commissionTotal?: number;
  commissionBreakdown?: Array<{
    level: number;
    role: string;
    beneficiaryId: string;
    beneficiaryName?: string;
    rate: number;
    amount: number;
    commissionId: string;
    userLevel?: number;
  }>;
  commissionSkipped?: Array<{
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
  }>;
  createdAt: Date;
  updatedAt: Date;
}

const addressSchema = new Schema<OrderAddress>(
  {
    name: { type: String, required: true },
    phone: { type: String, required: true },
    line1: { type: String, required: true },
    line2: { type: String },
    city: { type: String, required: true },
    state: { type: String, required: true },
    pincode: { type: String, required: true },
    country: { type: String, required: true, default: 'India' },
  },
  { _id: false },
);

const orderItemSchema = new Schema<OrderItem>(
  {
    productId: { type: String, required: true },
    variantId: { type: String, default: null },
    name: { type: String, required: true },
    sku: { type: String, required: true },
    image: { type: String },
    categoryId: { type: String, index: true },
    categoryName: { type: String },
    subcategoryId: { type: String, index: true },
    subcategoryName: { type: String },
    sellerId: { type: String, index: true },
    sellerName: { type: String },
    storeId: { type: String, index: true },
    storeName: { type: String },
    itemStatus: {
      type: String,
      enum: [...ITEM_STATUSES],
      default: 'pending',
      index: true,
    },
    sellerAcceptanceStatus: {
      type: String,
      enum: ['pending', 'accepted', 'rejected'],
      default: 'pending',
      index: true,
    },
    sellerRejectionReason: { type: String, default: null },
    sellerAcceptedAt: { type: Date, default: null },
    sellerRejectedAt: { type: Date, default: null },
    courierName: { type: String },
    trackingNumber: { type: String },
    dispatchedAt: { type: Date },
    deliveredAt: { type: Date },
    quantity: { type: Number, required: true, min: 1 },
    unitMrp: { type: Number, required: true },
    unitSellingPrice: { type: Number, required: true },
    unitApplicablePrice: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    taxRate: { type: Number, default: 18 },
    taxAmount: { type: Number, default: 0 },
    lineTotal: { type: Number, required: true },
  },
  { _id: false },
);

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    customerEmail: { type: String, required: true, index: true },
    customerName: { type: String, required: true },
    shippingAddress: { type: addressSchema, required: true },
    billingAddress: { type: addressSchema, required: true },
    items: [orderItemSchema],
    pricing: {
      subtotal: { type: Number, required: true },
      couponDiscount: { type: Number, default: 0 },
      shippingCharge: { type: Number, default: 0 },
      tax: { type: Number, default: 0 },
      grandTotal: { type: Number, required: true },
      walletAmountPaid: { type: Number, default: 0 },
      gatewayAmount: { type: Number },
    },
    couponCode: { type: String, default: null },
    paymentStatus: {
      type: String,
      enum: [...PAYMENT_STATUSES],
      default: 'pending',
      index: true,
    },
    fulfilmentStatus: {
      type: String,
      enum: [...ORDER_FULFILMENT_STATUSES],
      default: 'pending',
      index: true,
    },
    sellerAcceptanceStatus: {
      type: String,
      enum: ['pending', 'accepted', 'rejected'],
      default: 'pending',
      index: true,
    },
    sellerRejectionReason: { type: String, default: null },
    sellerAcceptedAt: { type: Date, default: null },
    sellerRejectedAt: { type: Date, default: null },
    shadowfaxDetails: { type: Schema.Types.Mixed, default: null },
    deliveryDetails: { type: Schema.Types.Mixed, default: null },
    paymentMethod: { type: String, default: 'Cashfree' },
    paymentReference: { type: String, default: null },
    cashfreeOrderId: { type: String, default: null },
    gatewayOrderId: { type: String, default: null },
    invoiceId: { type: String, default: null },
    trackingNumber: { type: String, default: null },
    shippingProvider: { type: String, default: null },
    statusHistory: [
      {
        status: { type: String, required: true },
        changedBy: { type: String, required: true },
        changedAt: { type: String, required: true },
        note: { type: String },
      },
    ],
    notes: { type: String },
    commissionProcessed: { type: Boolean, default: false },
    commissionMargin: { type: Number, default: 0 },
    commissionTotal: { type: Number, default: 0 },
    commissionBreakdown: { type: Array, default: [] },
    commissionSkipped: { type: Array, default: [] },
  },
  { timestamps: true },
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ fulfilmentStatus: 1, createdAt: -1 });
orderSchema.index({ paymentStatus: 1, createdAt: -1 });
orderSchema.index({ sellerAcceptanceStatus: 1, fulfilmentStatus: 1, createdAt: -1 });
orderSchema.index({ sellerAcceptanceStatus: 1, createdAt: -1 });
orderSchema.index({ paymentStatus: 1, fulfilmentStatus: 1, createdAt: -1 });
orderSchema.index({ paymentStatus: 1, sellerAcceptanceStatus: 1, createdAt: -1 });
orderSchema.index({ 'items.sellerId': 1, createdAt: -1 });
orderSchema.index({ 'items.storeId': 1, createdAt: -1 });
orderSchema.index({ 'items.categoryId': 1, createdAt: -1 });
orderSchema.index({ 'items.subcategoryId': 1, createdAt: -1 });
orderSchema.index({ 'deliveryDetails.partnerId': 1, createdAt: -1 });
orderSchema.index({ 'shadowfaxDetails.awbNumber': 1 }, { sparse: true });
orderSchema.index({ trackingNumber: 1 }, { sparse: true });
orderSchema.index({ commissionProcessed: 1, commissionTotal: 1, createdAt: -1 });
orderSchema.index({ paymentStatus: 1, commissionProcessed: 1, createdAt: -1 });
orderSchema.index({ 'pricing.grandTotal': -1, createdAt: -1 });
orderSchema.index({ commissionTotal: -1, createdAt: -1 });
orderSchema.index(
  { fulfilmentStatus: 1, 'shadowfaxDetails.awbNumber': 1, createdAt: -1 },
  { partialFilterExpression: { sellerAcceptanceStatus: 'accepted' } },
);
orderSchema.index({ createdAt: -1 });

export const Order = mongoose.model<IOrder>('Order', orderSchema);
