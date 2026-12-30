import mongoose, { Document, Schema } from 'mongoose';

export type PayzoPaymentPurpose = 'recharge' | 'bill' | 'wallet_topup';
export type PayzoPaymentStatus = 'created' | 'success' | 'failed' | 'refunded' | 'pending';

export interface IPayzoPaymentTransaction extends Document {
  transactionId: string;
  orderId: string;
  orderNumber: string;
  purpose: PayzoPaymentPurpose;
  userId?: string;
  amount: number; // in paise
  currency: string;
  method: string;
  gateway: 'razorpay' | 'wallet';
  status: PayzoPaymentStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  gatewaySignature?: string;
  isMock?: boolean;
  webhookProcessed?: boolean;
  environment?: 'production' | 'sandbox';
  errorDescription?: string;
  failureReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const payzoPaymentTransactionSchema = new Schema<IPayzoPaymentTransaction>(
  {
    transactionId: { type: String, required: true, unique: true, index: true },
    orderId: { type: String, required: true, index: true },
    orderNumber: { type: String, required: true, index: true },
    purpose: {
      type: String,
      enum: ['recharge', 'bill', 'wallet_topup'],
      required: true,
      index: true,
    },
    userId: { type: String, index: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    method: { type: String, default: 'razorpay' },
    gateway: { type: String, enum: ['razorpay', 'wallet'], default: 'razorpay', index: true },
    status: {
      type: String,
      enum: ['created', 'success', 'failed', 'refunded', 'pending'],
      default: 'created',
      index: true,
    },
    razorpayOrderId: { type: String, index: true, sparse: true },
    razorpayPaymentId: { type: String, index: true, sparse: true },
    razorpaySignature: { type: String },
    gatewayOrderId: { type: String, index: true, sparse: true },
    gatewayPaymentId: { type: String, index: true, sparse: true },
    gatewaySignature: { type: String },
    isMock: { type: Boolean, default: false },
    webhookProcessed: { type: Boolean, default: false },
    environment: { type: String, enum: ['production', 'sandbox'], default: 'sandbox' },
    errorDescription: { type: String },
    failureReason: { type: String },
  },
  {
    timestamps: true,
    collection: 'payzo_payment_transactions',
  },
);

payzoPaymentTransactionSchema.index({ orderId: 1, status: 1 });
payzoPaymentTransactionSchema.index({ userId: 1, createdAt: -1 });

export const PayzoPaymentTransaction = mongoose.model<IPayzoPaymentTransaction>(
  'PayzoPaymentTransaction',
  payzoPaymentTransactionSchema,
);
