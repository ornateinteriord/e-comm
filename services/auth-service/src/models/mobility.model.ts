import mongoose, { Schema, Document } from 'mongoose';

export type MobilityBrand = 'odotaxi' | 'vaygo';
export type MobilityUserRole = 'user' | 'partner';

export interface IMobilitySavedPlace {
  id: string;
  label: string;
  locationId: string;
  address: string;
}

export interface IMobilityUser extends Document {
  brand: MobilityBrand;
  accountKey: string;
  externalId: string;
  role: MobilityUserRole;
  name: string;
  phone: string;
  email: string;
  memberSince: string;
  preferredPayment: string;
  savedPlaces?: IMobilitySavedPlace[];
  savedAddresses?: IMobilitySavedPlace[];
  partnerDetails?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const savedPlaceSchema = new Schema<IMobilitySavedPlace>(
  {
    id: { type: String, required: true },
    label: { type: String, required: true },
    locationId: { type: String, required: true },
    address: { type: String, required: true },
  },
  { _id: false },
);

const mobilityUserSchema = new Schema<IMobilityUser>(
  {
    brand: { type: String, enum: ['odotaxi', 'vaygo'], required: true, index: true },
    accountKey: { type: String, required: true, index: true },
    externalId: { type: String, required: true, unique: true, index: true },
    role: { type: String, enum: ['user', 'partner'], required: true, index: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true, index: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    memberSince: { type: String, required: true },
    preferredPayment: { type: String, default: 'upi' },
    savedPlaces: { type: [savedPlaceSchema], default: undefined },
    savedAddresses: { type: [savedPlaceSchema], default: undefined },
    partnerDetails: { type: Schema.Types.Mixed, default: undefined },
  },
  {
    timestamps: true,
    collection: 'mobility_users',
    toJSON: {
      virtuals: false,
      transform: (_doc, ret: Record<string, unknown>) => {
        ret.id = ret.externalId;
        delete ret._id;
        delete ret.__v;
        delete ret.externalId;
        delete ret.accountKey;
        delete ret.brand;
        return ret;
      },
    },
  },
);

mobilityUserSchema.index({ brand: 1, accountKey: 1 }, { unique: true });

export const MobilityUser =
  (mongoose.models.MobilityUser as mongoose.Model<IMobilityUser>) ||
  mongoose.model<IMobilityUser>('MobilityUser', mobilityUserSchema, 'mobility_users');

export interface IMobilitySupportTicket extends Document {
  brand: MobilityBrand;
  ticketId: string;
  category: string;
  rideId?: string;
  orderId?: string;
  subject: string;
  description: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  submittedAt: string;
  createdAt: Date;
  updatedAt: Date;
}

const mobilitySupportTicketSchema = new Schema<IMobilitySupportTicket>(
  {
    brand: { type: String, enum: ['odotaxi', 'vaygo'], required: true, index: true },
    ticketId: { type: String, required: true, unique: true, index: true },
    category: { type: String, required: true, trim: true },
    rideId: { type: String, trim: true },
    orderId: { type: String, trim: true },
    subject: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['open', 'in_progress', 'resolved', 'closed'],
      default: 'open',
      index: true,
    },
    submittedAt: { type: String, required: true },
  },
  {
    timestamps: true,
    collection: 'mobility_support_tickets',
  },
);

export const MobilitySupportTicket =
  (mongoose.models.MobilitySupportTicket as mongoose.Model<IMobilitySupportTicket>) ||
  mongoose.model<IMobilitySupportTicket>(
    'MobilitySupportTicket',
    mobilitySupportTicketSchema,
    'mobility_support_tickets',
  );

export interface IVaygoEnterpriseLead extends Document {
  leadId: string;
  companyName: string;
  contactPerson: string;
  email: string;
  phone: string;
  payload?: Record<string, unknown>;
  submittedAt: string;
  createdAt: Date;
  updatedAt: Date;
}

const vaygoEnterpriseLeadSchema = new Schema<IVaygoEnterpriseLead>(
  {
    leadId: { type: String, required: true, unique: true, index: true },
    companyName: { type: String, required: true, trim: true },
    contactPerson: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true },
    payload: { type: Schema.Types.Mixed, default: undefined },
    submittedAt: { type: String, required: true },
  },
  {
    timestamps: true,
    collection: 'vaygo_enterprise_leads',
  },
);

export const VaygoEnterpriseLead =
  (mongoose.models.VaygoEnterpriseLead as mongoose.Model<IVaygoEnterpriseLead>) ||
  mongoose.model<IVaygoEnterpriseLead>(
    'VaygoEnterpriseLead',
    vaygoEnterpriseLeadSchema,
    'vaygo_enterprise_leads',
  );
