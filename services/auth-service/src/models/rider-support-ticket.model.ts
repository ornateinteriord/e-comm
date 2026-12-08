import mongoose, { Document, Schema } from 'mongoose';
import type {
  RiderSupportAttachment,
  RiderSupportCategory,
  RiderSupportFieldChange,
  RiderSupportMessage,
  RiderSupportPriority,
  RiderSupportStatus,
} from '@ornate/types';

export interface IRiderSupportTicket extends Document {
  ticketNumber: string;
  partnerId: mongoose.Types.ObjectId;
  partnerCode: string;
  partnerName: string;
  partnerMobile: string;
  category: RiderSupportCategory;
  priority: RiderSupportPriority;
  status: RiderSupportStatus;
  subject: string;
  relatedOrderNumber?: string;
  relatedAssignmentId?: string;
  requestedFieldChange?: RiderSupportFieldChange;
  messages: Array<
    Omit<RiderSupportMessage, 'createdAt'> & {
      _id?: mongoose.Types.ObjectId;
      attachments?: RiderSupportAttachment[];
      createdAt: Date;
    }
  >;
  lastMessagePreview?: string;
  lastMessageBy?: 'rider' | 'admin' | 'system';
  lastMessageAt: Date;
  assignedAdminId?: string;
  assignedAdminName?: string;
  resolutionNote?: string;
  resolvedAt?: Date;
  closedAt?: Date;
  hasUnreadAdminReply: boolean;
  hasUnreadRiderMessage: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const attachmentSchema = new Schema<RiderSupportAttachment>(
  {
    url: { type: String, required: true, trim: true },
    fileId: { type: String, trim: true },
    name: { type: String, trim: true },
  },
  { _id: false },
);

const messageSchema = new Schema(
  {
    senderRole: {
      type: String,
      enum: ['rider', 'admin', 'system'],
      required: true,
    },
    senderId: { type: String, trim: true },
    senderName: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    attachments: { type: [attachmentSchema], default: [] },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const riderSupportTicketSchema = new Schema<IRiderSupportTicket>(
  {
    ticketNumber: { type: String, required: true, unique: true, trim: true },
    partnerId: {
      type: Schema.Types.ObjectId,
      ref: 'DeliveryPartner',
      required: true,
      index: true,
    },
    partnerCode: { type: String, required: true, trim: true },
    partnerName: { type: String, required: true, trim: true },
    partnerMobile: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: [
        'order_delivery',
        'payout_cod',
        'profile_kyc_change',
        'app_technical',
        'safety_incident',
        'general',
      ],
      default: 'general',
      index: true,
    },
    priority: {
      type: String,
      enum: ['low', 'normal', 'high', 'urgent'],
      default: 'normal',
      index: true,
    },
    status: {
      type: String,
      enum: ['open', 'in_progress', 'waiting_on_rider', 'resolved', 'closed'],
      default: 'open',
      index: true,
    },
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    relatedOrderNumber: { type: String, trim: true },
    relatedAssignmentId: { type: String, trim: true },
    requestedFieldChange: {
      fieldGroup: { type: String, trim: true },
      currentValue: { type: String, trim: true },
      requestedValue: { type: String, trim: true },
    },
    messages: { type: [messageSchema], default: [] },
    lastMessagePreview: { type: String, trim: true },
    lastMessageBy: { type: String, enum: ['rider', 'admin', 'system'] },
    lastMessageAt: { type: Date, default: Date.now, index: true },
    assignedAdminId: { type: String, trim: true },
    assignedAdminName: { type: String, trim: true },
    resolutionNote: { type: String, trim: true },
    resolvedAt: { type: Date },
    closedAt: { type: Date },
    hasUnreadAdminReply: { type: Boolean, default: false, index: true },
    hasUnreadRiderMessage: { type: Boolean, default: true, index: true },
  },
  {
    timestamps: true,
    collection: 'rider_support_tickets',
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        if (ret.partnerId) ret.partnerId = String(ret.partnerId);
        if (Array.isArray(ret.messages)) {
          ret.messages = ret.messages.map((m: Record<string, unknown>) => ({
            ...m,
            id: m._id ? String(m._id) : undefined,
          }));
        }
        return ret;
      },
    },
  },
);

riderSupportTicketSchema.index({ partnerId: 1, lastMessageAt: -1 });
riderSupportTicketSchema.index({ status: 1, lastMessageAt: -1 });
riderSupportTicketSchema.index({ hasUnreadRiderMessage: -1, lastMessageAt: -1 });
riderSupportTicketSchema.index({ partnerId: 1, status: 1, lastMessageAt: -1 });
riderSupportTicketSchema.index({ partnerId: 1, hasUnreadAdminReply: 1 });

export const RiderSupportTicket = mongoose.model<IRiderSupportTicket>(
  'RiderSupportTicket',
  riderSupportTicketSchema,
);

const counterSchema = new Schema<{ _id: string; seq: number }>(
  {
    _id: { type: String, required: true },
    seq: { type: Number, required: true },
  },
  { collection: 'support_counters', versionKey: false },
);

const SupportCounter =
  mongoose.models.SupportCounter || mongoose.model<{ _id: string; seq: number }>('SupportCounter', counterSchema);

export async function generateNextSupportTicketNumber(): Promise<string> {
  const updated = await SupportCounter.findOneAndUpdate(
    { _id: 'rider_support_ticket' },
    { $inc: { seq: 1 } },
    { upsert: true, new: true },
  );
  const seq = updated?.seq ?? 1;
  return `SUP-${1000 + seq}`;
}
