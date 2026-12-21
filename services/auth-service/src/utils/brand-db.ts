import { mongoose } from '@ornate/db';

export type BrandName = 'vaygo' | 'odotaxi';

export type BrandReferralType =
  | 'vendor'
  | 'eshopy_customer'
  | 'vaygo_user'
  | 'vaygo_partner'
  | 'odotaxi_user'
  | 'odotaxi_partner';

export interface BrandCustomerDoc {
  _id: mongoose.Types.ObjectId;
  customerId: string;
  name: string;
  fullName: string;
  email: string;
  mobileNumber: string;
  phone: string;
  passwordHash: string;
  role: 'customer';
  authSource: 'native' | 'eshopy';
  linkedEshopyCustomerId?: string | null;
  referralCode?: string | null;
  referralName?: string | null;
  referralType?: BrandReferralType | null;
  country?: string;
  state?: string;
  city?: string;
  pincode?: string;
  avatar?: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

function getMongoClient() {
  const conn = mongoose.connection as unknown as {
    getClient?: () => { db: (name: string) => mongoose.mongo.Db };
    client?: { db: (name: string) => mongoose.mongo.Db };
    useDb: (name: string) => { db?: mongoose.mongo.Db };
  };
  return typeof conn.getClient === 'function' ? conn.getClient() : conn.client;
}

export function getBrandDbName(brand: BrandName): string {
  if (brand === 'vaygo') return process.env.VAYGO_DB_NAME || 'vaygo_db';
  return process.env.ODOTAXI_DB_NAME || 'odotaxi_db';
}

export function getBrandDb(brand: BrandName): mongoose.mongo.Db {
  const dbName = getBrandDbName(brand);
  const client = getMongoClient();
  return client ? client.db(dbName) : mongoose.connection.useDb(dbName).db!;
}

export function getAuthDb(): mongoose.mongo.Db {
  const dbName = process.env.AUTH_DB_NAME || 'ornate_auth';
  const client = getMongoClient();
  return client ? client.db(dbName) : mongoose.connection.useDb(dbName).db!;
}

export function getEcashDb(): mongoose.mongo.Db {
  const dbName = process.env.ECASH_DB_NAME || 'e-cash';
  const client = getMongoClient();
  return client ? client.db(dbName) : mongoose.connection.useDb(dbName).db!;
}

export function getBrandCustomersCollection(brand: BrandName) {
  return getBrandDb(brand).collection<BrandCustomerDoc>('customers');
}

export async function generateNextBrandCustomerId(brand: BrandName): Promise<string> {
  const prefix = brand === 'vaygo' ? 'VYG-U' : 'ODO-U';
  const col = getBrandCustomersCollection(brand);
  const regex = new RegExp(`^${prefix}(\\d+)$`);
  const last = await col
    .find({ customerId: regex }, { projection: { customerId: 1 } })
    .sort({ createdAt: -1 })
    .limit(20)
    .toArray();

  let maxNum = 0;
  for (const row of last) {
    const m = String(row.customerId || '').match(regex);
    if (m) {
      maxNum = Math.max(maxNum, parseInt(m[1], 10));
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(5, '0')}`;
}

export function serializeBrandCustomer(doc: Partial<BrandCustomerDoc> & { _id?: unknown }) {
  const unifiedId = doc.linkedEshopyCustomerId || doc.customerId || '';
  return {
    id: doc._id ? String(doc._id) : '',
    customerId: doc.customerId || unifiedId,
    referralSelfCode: unifiedId, // unified ID for sharing QR/referral code
    name: doc.name || doc.fullName || 'User',
    fullName: doc.fullName || doc.name || 'User',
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
  };
}
