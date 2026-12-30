import mongoose, { Document, Schema } from 'mongoose';

export type PayzoServiceCategory =
  | 'mobile_prepaid'
  | 'mobile_postpaid'
  | 'dth'
  | 'electricity'
  | 'water'
  | 'gas'
  | 'broadband'
  | 'fastag'
  | 'insurance'
  | 'google_play'
  | 'credit_card';

export type PayzoOrderStatus =
  | 'AWAITING_PAYMENT'
  | 'INITIATED'
  | 'PENDING'
  | 'SUCCESS'
  | 'FAILED'
  | 'DISPUTE_OPEN'
  | 'REFUNDED';

export interface IRechargeOrder extends Document {
  orderId: string;
  userId: string;
  orderType: 'recharge' | 'bill';
  serviceCategory: PayzoServiceCategory;
  categoryLabel: string;
  operatorCode: string;
  operatorName: string;
  circleCode: string;
  circleName?: string;
  accountNumber: string;
  extraParams?: {
    value1?: string;
    value2?: string;
  };
  billFetchSnapshot?: {
    customerName?: string;
    dueAmount?: number;
    dueDate?: string;
    billNumber?: string;
    billDate?: string;
  };
  amountRupees: number;
  convenienceFeePaise: number;
  gstPaise: number;
  discountPaise: number;
  payableAmountPaise: number;
  promoCode?: string;
  paymentMethod: 'razorpay' | 'wallet';
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  paymentTransactionId?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  a1Txid?: string;
  opid?: string;
  status: PayzoOrderStatus;
  failureReason?: string;
  providerMode: 'local_sandbox' | 'a1_sandbox' | 'a1_live';
  isSandbox: boolean;
  lastStatusCheckedAt?: Date;
  settledAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const rechargeOrderSchema = new Schema<IRechargeOrder>(
  {
    orderId: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    orderType: { type: String, enum: ['recharge', 'bill'], required: true },
    serviceCategory: { type: String, required: true, index: true },
    categoryLabel: { type: String, required: true },
    operatorCode: { type: String, required: true, index: true },
    operatorName: { type: String, required: true },
    circleCode: { type: String, default: '0' },
    circleName: { type: String },
    accountNumber: { type: String, required: true, index: true },
    extraParams: {
      value1: { type: String },
      value2: { type: String },
    },
    billFetchSnapshot: {
      customerName: { type: String },
      dueAmount: { type: Number },
      dueDate: { type: String },
      billNumber: { type: String },
      billDate: { type: String },
    },
    amountRupees: { type: Number, required: true, min: 10 },
    convenienceFeePaise: { type: Number, default: 0 },
    gstPaise: { type: Number, default: 0 },
    discountPaise: { type: Number, default: 0 },
    payableAmountPaise: { type: Number, required: true, min: 100 },
    promoCode: { type: String },
    paymentMethod: { type: String, enum: ['razorpay', 'wallet'], required: true },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending',
      index: true,
    },
    paymentTransactionId: { type: String, index: true, sparse: true },
    razorpayOrderId: { type: String, index: true, sparse: true },
    razorpayPaymentId: { type: String, index: true, sparse: true },
    a1Txid: { type: String, index: true, sparse: true },
    opid: { type: String },
    status: {
      type: String,
      enum: ['AWAITING_PAYMENT', 'INITIATED', 'PENDING', 'SUCCESS', 'FAILED', 'DISPUTE_OPEN', 'REFUNDED'],
      default: 'AWAITING_PAYMENT',
      index: true,
    },
    failureReason: { type: String },
    providerMode: {
      type: String,
      enum: ['local_sandbox', 'a1_sandbox', 'a1_live'],
      default: 'local_sandbox',
    },
    isSandbox: { type: Boolean, default: true },
    lastStatusCheckedAt: { type: Date },
    settledAt: { type: Date },
  },
  {
    timestamps: true,
    collection: 'payzo_recharge_orders',
  },
);

rechargeOrderSchema.index({ userId: 1, createdAt: -1 });
rechargeOrderSchema.index({ status: 1, createdAt: -1 });

export const RechargeOrder = mongoose.model<IRechargeOrder>('RechargeOrder', rechargeOrderSchema);
