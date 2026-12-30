import mongoose, { Document, Schema } from 'mongoose';

export interface IWebhookLog extends Document {
  source: 'a1topup' | 'razorpay';
  orderId?: string;
  status?: string;
  payload: Record<string, unknown>;
  headers?: Record<string, unknown>;
  sourceIp?: string;
  processed: boolean;
  note?: string;
  createdAt: Date;
}

const webhookLogSchema = new Schema<IWebhookLog>(
  {
    source: { type: String, enum: ['a1topup', 'razorpay'], required: true, index: true },
    orderId: { type: String, index: true },
    status: { type: String },
    payload: { type: Schema.Types.Mixed, required: true },
    headers: { type: Schema.Types.Mixed },
    sourceIp: { type: String },
    processed: { type: Boolean, default: false },
    note: { type: String },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'payzo_webhook_logs',
  },
);

export const WebhookLog = mongoose.model<IWebhookLog>('PayzoWebhookLog', webhookLogSchema);
