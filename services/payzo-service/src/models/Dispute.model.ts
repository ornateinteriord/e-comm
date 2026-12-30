import mongoose, { Document, Schema } from 'mongoose';

export type DisputeStatus = 'open' | 'refunded' | 'not_accepted' | 'rejected';

export interface IDispute extends Document {
  disputeId: string;
  userId: string;
  orderId: string;
  a1Txid?: string;
  a1DisputeId?: string;
  reason: string;
  status: DisputeStatus;
  providerReply?: string;
  raisedAt: Date;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const disputeSchema = new Schema<IDispute>(
  {
    disputeId: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    orderId: { type: String, required: true, index: true },
    a1Txid: { type: String },
    a1DisputeId: { type: String },
    reason: { type: String, required: true },
    status: {
      type: String,
      enum: ['open', 'refunded', 'not_accepted', 'rejected'],
      default: 'open',
      index: true,
    },
    providerReply: { type: String },
    raisedAt: { type: Date, default: Date.now },
    resolvedAt: { type: Date },
  },
  {
    timestamps: true,
    collection: 'payzo_disputes',
  },
);

export const Dispute = mongoose.model<IDispute>('PayzoDispute', disputeSchema);
