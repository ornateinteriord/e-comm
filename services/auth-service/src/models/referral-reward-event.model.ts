import mongoose, { Schema, Document } from 'mongoose';

export interface IReferralRewardStep {
  stepOrder: number;
  entityType: 'customer' | 'vendor';
  entityId: string;
  displayCode: string;
  name: string;
  mobileNumber?: string;
  email?: string;
  relation: string;
  levelBefore: number | null;
  levelAfter: number | null;
  levelDelta: number;
  tokenBefore: number;
  tokenAfter: number;
  tokenDelta: number;
}

export interface IReferralRewardEvent extends Document {
  newCustomerId: string;
  customerCode: string;
  customerName: string;
  customerEmail?: string;
  customerMobile?: string;
  referralCode?: string | null;
  referralName?: string | null;
  referralType?: 'vendor' | 'customer' | string | null;
  vendorId?: string | null;
  vendorName?: string | null;
  maxCap: number;
  totalTokensDistributed: number;
  customerStepsCount: number;
  vendorStepsCount: number;
  cappedAtMax: boolean;
  steps: IReferralRewardStep[];
  createdAt: Date;
  updatedAt: Date;
}

const referralRewardStepSchema = new Schema<IReferralRewardStep>(
  {
    stepOrder: { type: Number, required: true },
    entityType: { type: String, enum: ['customer', 'vendor'], required: true },
    entityId: { type: String, required: true },
    displayCode: { type: String, required: true },
    name: { type: String, required: true },
    mobileNumber: { type: String },
    email: { type: String },
    relation: { type: String, required: true },
    levelBefore: { type: Number, default: null },
    levelAfter: { type: Number, default: null },
    levelDelta: { type: Number, default: 0 },
    tokenBefore: { type: Number, required: true },
    tokenAfter: { type: Number, required: true },
    tokenDelta: { type: Number, default: 1 },
  },
  { _id: false },
);

const referralRewardEventSchema = new Schema<IReferralRewardEvent>(
  {
    newCustomerId: { type: String, required: true, unique: true, index: true },
    customerCode: { type: String, required: true, index: true },
    customerName: { type: String, required: true },
    customerEmail: { type: String },
    customerMobile: { type: String },
    referralCode: { type: String, default: null },
    referralName: { type: String, default: null },
    referralType: { type: String, default: null },
    vendorId: { type: String, default: null },
    vendorName: { type: String, default: null },
    maxCap: { type: Number, default: 20 },
    totalTokensDistributed: { type: Number, default: 0 },
    customerStepsCount: { type: Number, default: 0 },
    vendorStepsCount: { type: Number, default: 0 },
    cappedAtMax: { type: Boolean, default: false },
    steps: { type: [referralRewardStepSchema], default: [] },
  },
  {
    timestamps: true,
    collection: 'referral_reward_events',
  },
);

referralRewardEventSchema.index({ createdAt: -1 });

export const ReferralRewardEvent = mongoose.model<IReferralRewardEvent>(
  'ReferralRewardEvent',
  referralRewardEventSchema,
);

