import mongoose, { Document, Schema } from 'mongoose';

export interface ISupportTicket extends Document {
  ticketId: string;
  userId?: string;
  category: string;
  transactionId?: string;
  subject: string;
  description: string;
  status: 'open' | 'in_progress' | 'resolved';
  createdAt: Date;
  updatedAt: Date;
}

const supportTicketSchema = new Schema<ISupportTicket>(
  {
    ticketId: { type: String, required: true, unique: true, index: true },
    userId: { type: String, index: true },
    category: { type: String, required: true },
    transactionId: { type: String },
    subject: { type: String, required: true },
    description: { type: String, required: true },
    status: { type: String, enum: ['open', 'in_progress', 'resolved'], default: 'open' },
  },
  {
    timestamps: true,
    collection: 'payzo_support_tickets',
  },
);

export const SupportTicket = mongoose.model<ISupportTicket>('PayzoSupportTicket', supportTicketSchema);
