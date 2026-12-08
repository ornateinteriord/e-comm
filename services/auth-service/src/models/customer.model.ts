import mongoose, { Schema, Document } from 'mongoose';
import type { UserRole } from '@ornate/types';

export interface ICustomer extends Document {
  customerId?: string;
  customer_id?: string;
  userId?: string;
  name: string;
  fullName: string;
  email: string;
  mobileNumber?: string;
  phone?: string;
  username?: string;
  passwordHash: string;
  role: UserRole;
  level: number;
  token: number;
  referralCode?: string;
  referralName?: string;
  referralType?: 'vendor' | 'customer';
  vendor_id?: string | null;
  vendor_name?: string | null;
  country?: string;
  state?: string;
  city?: string;
  pincode?: string;
  gender?: 'male' | 'female' | 'other' | 'prefer_not_to_say';
  avatar?: string;
  profilePicture?: string;
  isActive: boolean;
  emailVerified: boolean;
  isEmailVerified: boolean;
  emailOtp?: string;
  emailOtpExpires?: Date;
  emailVerificationToken?: string;
  emailVerificationExpires?: Date;
  resetPasswordToken?: string;
  resetPasswordExpires?: Date;
  totalOrders: number;
  totalSpent: number;
  walletBalance: number;
  createdAt: Date;
  updatedAt: Date;
}

const customerSchema = new Schema<ICustomer>(
  {
    customerId: { type: String, unique: true, sparse: true, index: true },
    customer_id: { type: String, sparse: true, index: true },
    userId: { type: String, index: true },
    name: { type: String, required: true, trim: true },
    fullName: { type: String, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    mobileNumber: { type: String, trim: true, index: true, sparse: true },
    phone: { type: String, trim: true, index: true, sparse: true },
    username: { type: String, trim: true, index: true, sparse: true },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: [
        'customer',
        'support',
        'catalog_manager',
        'inventory_manager',
        'order_manager',
        'finance_manager',
        'admin',
        'super_admin',
      ],
      default: 'customer',
    },
    level: { type: Number, default: 0, min: 0 },
    token: { type: Number, default: 0, min: 0 },
    referralCode: { type: String, trim: true, index: true },
    referralName: { type: String, trim: true },
    referralType: { type: String, enum: ['vendor', 'customer'], default: 'vendor' },
    vendor_id: { type: String, default: null },
    vendor_name: { type: String, default: null },
    country: { type: String, default: 'India', trim: true },
    state: { type: String, trim: true },
    city: { type: String, trim: true },
    pincode: { type: String, trim: true },
    gender: {
      type: String,
      enum: ['male', 'female', 'other', 'prefer_not_to_say'],
      default: 'prefer_not_to_say',
    },
    avatar: { type: String },
    profilePicture: { type: String },
    isActive: { type: Boolean, default: true },
    emailVerified: { type: Boolean, default: false },
    isEmailVerified: { type: Boolean, default: false },
    emailOtp: { type: String, select: false },
    emailOtpExpires: { type: Date, select: false },
    emailVerificationToken: { type: String, select: false },
    emailVerificationExpires: { type: Date, select: false },
    resetPasswordToken: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
    totalOrders: { type: Number, default: 0 },
    totalSpent: { type: Number, default: 0 },
    walletBalance: { type: Number, default: 0, min: 0 },
  },
  {
    timestamps: true,
    collection: 'customers',
  },
);

// Pre-save hook to ensure userId, name, and phone are synced
customerSchema.pre('save', function (next) {
  if (!this.userId) {
    this.userId = this._id.toString();
  }
  if (!this.fullName && this.name) {
    this.fullName = this.name;
  }
  if (!this.name && this.fullName) {
    this.name = this.fullName;
  }
  if (!this.phone && this.mobileNumber) {
    this.phone = this.mobileNumber;
  }
  if (!this.mobileNumber && this.phone) {
    this.mobileNumber = this.phone;
  }
  if (!this.username && this.mobileNumber) {
    this.username = this.mobileNumber;
  }
  if (!this.customer_id && this.customerId) {
    this.customer_id = this.customerId;
  }
  if (!this.customerId && this.customer_id) {
    this.customerId = this.customer_id;
  }
  if (this.isEmailVerified && !this.emailVerified) {
    this.emailVerified = true;
  }
  if (this.emailVerified && !this.isEmailVerified) {
    this.isEmailVerified = true;
  }
  if (this.avatar && !this.profilePicture) {
    this.profilePicture = this.avatar;
  }
  if (this.profilePicture && !this.avatar) {
    this.avatar = this.profilePicture;
  }
  if (this.referralType === 'vendor') {
    if (!this.vendor_id && this.referralCode) {
      this.vendor_id = this.referralCode;
    }
    if (!this.vendor_name && this.referralName) {
      this.vendor_name = this.referralName;
    }
  }
  next();
});

customerSchema.index({ role: 1, createdAt: -1 });
customerSchema.index({ vendor_id: 1, createdAt: -1 });
customerSchema.index({ createdAt: -1 });
customerSchema.index({ resetPasswordToken: 1, resetPasswordExpires: 1 }, { sparse: true });
customerSchema.index({ referralType: 1, createdAt: -1 });
customerSchema.index({ level: -1, token: -1, createdAt: -1 });
customerSchema.index({ token: -1, level: -1, createdAt: -1 });

export const Customer = mongoose.model<ICustomer>('Customer', customerSchema);

export async function generateNextCustomerId(): Promise<string> {
  const BASE_ID = 652010;

  // Find all customers with numeric customerId
  const customers = await Customer.find({ customerId: /^\d+$/ })
    .select('customerId')
    .lean();

  let maxNum = BASE_ID - 1; // if no customer exists yet, nextNum will be BASE_ID (652010)

  for (const c of customers) {
    if (c.customerId) {
      const num = parseInt(c.customerId, 10);
      if (!isNaN(num) && num > maxNum) {
        maxNum = num;
      }
    }
  }

  // Also check wallettransactions collection to ensure a deleted test customer ID is never recycled
  try {
    const txns = await mongoose.connection
      .collection('wallettransactions')
      .find({ customerId: /^\d+$/ }, { projection: { customerId: 1 } })
      .toArray();
    for (const t of txns) {
      if (t.customerId) {
        const num = parseInt(String(t.customerId), 10);
        if (!isNaN(num) && num > maxNum) {
          maxNum = num;
        }
      }
    }
  } catch {
    // ignore
  }

  const nextNum = maxNum + 1;
  return String(nextNum);
}

