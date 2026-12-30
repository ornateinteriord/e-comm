import mongoose, { Document, Schema } from 'mongoose';

export type PayzoAuthSource = 'native' | 'eshopy';
export type PayzoPreferredPayment = 'razorpay' | 'wallet';

export interface ISavedBiller {
  id: string;
  nickname: string;
  category: string;
  billerOrOperator: string;
  operatorCode?: string;
  circleCode?: string;
  accountNumber: string;
  extraParams?: Record<string, string>;
}

export interface IPayzoUserFields {
  customerId: string;
  name: string;
  fullName: string;
  email: string;
  mobileNumber: string;
  phone: string;
  passwordHash: string;
  role: 'customer';
  authSource: PayzoAuthSource;
  linkedEshopyCustomerId?: string | null;
  referralCode?: string | null;
  referralName?: string | null;
  referralType?: string | null;
  city?: string;
  state?: string;
  pincode?: string;
  country?: string;
  avatar?: string | null;
  walletBalancePaise: number;
  preferredPayment: PayzoPreferredPayment;
  savedBillers: ISavedBiller[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IPayzoUser extends IPayzoUserFields, Document {}

const savedBillerSchema = new Schema<ISavedBiller>(
  {
    id: { type: String, required: true },
    nickname: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    billerOrOperator: { type: String, required: true, trim: true },
    operatorCode: { type: String, trim: true },
    circleCode: { type: String, trim: true },
    accountNumber: { type: String, required: true, trim: true },
    extraParams: { type: Schema.Types.Mixed },
  },
  { _id: false },
);

const payzoUserSchema = new Schema<IPayzoUser>(
  {
    customerId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    mobileNumber: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['customer'], default: 'customer' },
    authSource: { type: String, enum: ['native', 'eshopy'], default: 'native', index: true },
    linkedEshopyCustomerId: { type: String, default: null, sparse: true, index: true },
    referralCode: { type: String, default: null },
    referralName: { type: String, default: null },
    referralType: { type: String, default: null },
    city: { type: String, default: '' },
    state: { type: String, default: '' },
    pincode: { type: String, default: '' },
    country: { type: String, default: 'India' },
    avatar: { type: String, default: null },
    walletBalancePaise: { type: Number, default: 0, min: 0 },
    preferredPayment: { type: String, enum: ['razorpay', 'wallet'], default: 'razorpay' },
    savedBillers: { type: [savedBillerSchema], default: [] },
    isActive: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    collection: 'payzo_users',
  },
);

payzoUserSchema.index({ email: 1 }, { unique: true, sparse: true });
payzoUserSchema.index({ mobileNumber: 1 }, { unique: true, sparse: true });

export const PayzoUser = mongoose.model<IPayzoUser>('PayzoUser', payzoUserSchema);

export function serializePayzoUser(doc: Partial<IPayzoUserFields> & { _id?: unknown }) {
  const walletBalancePaise = Number(doc.walletBalancePaise ?? 0);
  return {
    id: doc._id ? String(doc._id) : '',
    customerId: doc.customerId || '',
    name: doc.name || doc.fullName || 'Payzo User',
    fullName: doc.fullName || doc.name || 'Payzo User',
    email: doc.email || '',
    mobileNumber: doc.mobileNumber || doc.phone || '',
    phone: doc.phone || doc.mobileNumber || '',
    role: 'customer' as const,
    authSource: doc.authSource || 'native',
    linkedEshopyCustomerId: doc.linkedEshopyCustomerId || null,
    referralCode: doc.referralCode || null,
    referralName: doc.referralName || null,
    referralType: doc.referralType || null,
    city: doc.city || '',
    state: doc.state || '',
    pincode: doc.pincode || '',
    country: doc.country || 'India',
    avatar: doc.avatar || null,
    walletBalancePaise,
    walletBalance: Number((walletBalancePaise / 100).toFixed(2)),
    preferredPayment: doc.preferredPayment || 'razorpay',
    savedBillers: Array.isArray(doc.savedBillers) ? doc.savedBillers : [],
  };
}
