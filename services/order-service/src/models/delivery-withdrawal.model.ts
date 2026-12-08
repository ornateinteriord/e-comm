import mongoose, { Document, Schema } from 'mongoose';
import type {
  DeliveryBankDetails,
  DeliveryTrackingEvent,
  DeliveryWithdrawalMethod,
  DeliveryWithdrawalStatus,
} from '@ornate/types';

export interface IDeliveryWithdrawal extends Document {
  requestCode: string;
  partnerId: string;
  partnerMongoId?: string;
  partnerName: string;
  partnerPhone?: string;
  partnerEmail?: string;
  amountPaise: number;
  payoutMethod: DeliveryWithdrawalMethod;
  bankDetailsSnapshot: DeliveryBankDetails;
  status: DeliveryWithdrawalStatus;
  riderNote?: string;
  adminNote?: string;
  transactionRef?: string;
  requestedAt: Date;
  reviewedAt?: Date;
  paidAt?: Date;
  reviewedBy?: string;
  reviewedByName?: string;
  timeline: DeliveryTrackingEvent[];
  createdAt: Date;
  updatedAt: Date;
}

const bankSnapshotSchema = new Schema<DeliveryBankDetails>(
  {
    accountHolderName: { type: String, trim: true },
    accountNumber: { type: String, trim: true },
    ifscCode: { type: String, trim: true, uppercase: true },
    upiId: { type: String, trim: true },
  },
  { _id: false },
);

const timelineSchema = new Schema<DeliveryTrackingEvent>(
  {
    status: { type: String, required: true },
    note: { type: String },
    changedBy: { type: String },
    timestamp: { type: String, required: true },
  },
  { _id: false },
);

const deliveryWithdrawalSchema = new Schema<IDeliveryWithdrawal>(
  {
    requestCode: { type: String, required: true, unique: true, index: true },
    partnerId: { type: String, required: true, index: true },
    partnerMongoId: { type: String, index: true },
    partnerName: { type: String, required: true, trim: true },
    partnerPhone: { type: String, trim: true },
    partnerEmail: { type: String, trim: true },
    amountPaise: { type: Number, required: true, min: 100 },
    payoutMethod: {
      type: String,
      enum: ['bank_transfer', 'upi'],
      default: 'bank_transfer',
    },
    bankDetailsSnapshot: { type: bankSnapshotSchema, required: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'paid', 'rejected', 'cancelled'],
      default: 'pending',
      index: true,
    },
    riderNote: { type: String, trim: true, maxlength: 240 },
    adminNote: { type: String, trim: true, maxlength: 400 },
    transactionRef: { type: String, trim: true, maxlength: 120 },
    requestedAt: { type: Date, default: Date.now },
    reviewedAt: { type: Date },
    paidAt: { type: Date },
    reviewedBy: { type: String },
    reviewedByName: { type: String },
    timeline: { type: [timelineSchema], default: [] },
  },
  {
    timestamps: true,
    collection: 'delivery_withdrawals',
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: Record<string, unknown>) => {
        ret.id = ret._id ? String(ret._id) : ret.id;
        delete ret.__v;
        return ret;
      },
    },
  },
);

deliveryWithdrawalSchema.index({ partnerId: 1, createdAt: -1 });
deliveryWithdrawalSchema.index({ partnerId: 1, status: 1, createdAt: -1 });
deliveryWithdrawalSchema.index({ status: 1, createdAt: -1 });
deliveryWithdrawalSchema.index({ status: 1, payoutMethod: 1, createdAt: -1 });
deliveryWithdrawalSchema.index({ payoutMethod: 1, createdAt: -1 });
deliveryWithdrawalSchema.index({ requestedAt: -1 });
deliveryWithdrawalSchema.index({ createdAt: -1 });

export const DeliveryWithdrawal = mongoose.model<IDeliveryWithdrawal>(
  'DeliveryWithdrawal',
  deliveryWithdrawalSchema,
);
