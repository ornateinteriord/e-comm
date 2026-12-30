import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { createLogger } from '@ornate/logger';
import { getPayzoConfig } from '../config/env.js';
import { IPayzoUser, PayzoUser, serializePayzoUser } from '../models/PayzoUser.model.js';
import {
  signPayzoAccessToken,
  signPayzoRefreshToken,
  verifyPayzoRefreshToken,
} from '../middleware/auth.middleware.js';
import { normalizeMobile } from '../utils/orderId.js';

const log = createLogger('payzo-auth-service');

function getAuthDb(): mongoose.mongo.Db {
  const cfg = getPayzoConfig();
  const conn = mongoose.connection as unknown as {
    getClient?: () => { db: (name: string) => mongoose.mongo.Db };
    client?: { db: (name: string) => mongoose.mongo.Db };
    useDb: (name: string) => { db?: mongoose.mongo.Db };
  };
  const client = typeof conn.getClient === 'function' ? conn.getClient() : conn.client;
  return client ? client.db(cfg.authDbName) : mongoose.connection.useDb(cfg.authDbName).db!;
}

async function generateNextPayzoCustomerId(): Promise<string> {
  const prefix = 'PZO-U';
  const regex = /^PZO-U(\d+)$/;
  const last = await PayzoUser.find({ customerId: regex })
    .select('customerId')
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();

  let maxNum = 0;
  for (const row of last) {
    const m = String(row.customerId || '').match(regex);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  return `${prefix}${String(maxNum + 1).padStart(5, '0')}`;
}

function issueTokens(user: IPayzoUser) {
  const accessToken = signPayzoAccessToken({
    userId: String(user._id),
    email: user.email,
    customerId: user.customerId,
    role: 'customer',
  });
  const refreshToken = signPayzoRefreshToken({ userId: String(user._id) });
  return { accessToken, refreshToken };
}

export class PayzoAuthError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function registerPayzoUser(input: {
  name: string;
  mobileNumber: string;
  email?: string;
  password: string;
  city?: string;
}) {
  const cfg = getPayzoConfig();
  const cleanName = input.name.trim();
  const cleanMobile = normalizeMobile(input.mobileNumber);
  const cleanEmail = (input.email?.trim() || `${cleanMobile}@customer.payzo.in`).toLowerCase();

  if (cleanName.length < 2) {
    throw new PayzoAuthError(422, 'INVALID_NAME', 'Full name must be at least 2 characters.');
  }
  if (cleanMobile.length !== 10) {
    throw new PayzoAuthError(422, 'INVALID_MOBILE', 'Enter a valid 10-digit mobile number.');
  }
  if (input.password.length < 6) {
    throw new PayzoAuthError(422, 'INVALID_PASSWORD', 'Password must be at least 6 characters.');
  }

  const existing = await PayzoUser.findOne({
    $or: [{ mobileNumber: cleanMobile }, { phone: cleanMobile }, { email: cleanEmail }],
  }).lean();

  if (existing) {
    throw new PayzoAuthError(
      409,
      'USER_EXISTS',
      `An account with this ${existing.email === cleanEmail ? 'email' : 'mobile number'} already exists.`,
    );
  }

  const [customerId, passwordHash] = await Promise.all([
    generateNextPayzoCustomerId(),
    bcrypt.hash(input.password, cfg.bcryptRounds),
  ]);

  const user = await PayzoUser.create({
    customerId,
    name: cleanName,
    fullName: cleanName,
    email: cleanEmail,
    mobileNumber: cleanMobile,
    phone: cleanMobile,
    passwordHash,
    role: 'customer',
    authSource: 'native',
    linkedEshopyCustomerId: null,
    city: input.city?.trim() || '',
    walletBalancePaise: 0,
    preferredPayment: 'razorpay',
    savedBillers: [],
    isActive: true,
  });

  const tokens = issueTokens(user);
  return { ...tokens, user: serializePayzoUser(user) };
}

export async function loginPayzoUser(input: { identifier: string; password: string }) {
  const identifier = input.identifier.trim();
  const password = input.password;
  if (!identifier || !password) {
    throw new PayzoAuthError(400, 'INVALID_INPUT', 'Mobile/email/ID and password are required.');
  }

  const digits = normalizeMobile(identifier);
  const escaped = identifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const or: Record<string, unknown>[] = [
    { email: identifier.toLowerCase() },
    { mobileNumber: identifier },
    { phone: identifier },
    { customerId: new RegExp(`^${escaped}$`, 'i') },
    { linkedEshopyCustomerId: new RegExp(`^${escaped}$`, 'i') },
  ];
  if (digits.length === 10) {
    or.push({ mobileNumber: digits }, { phone: digits });
  }

  const user = await PayzoUser.findOne({ $or: or });
  if (!user || user.isActive === false) {
    throw new PayzoAuthError(
      401,
      'INVALID_CREDENTIALS',
      'Invalid credentials or account not found. Try "Login with E-Shopy Account" if you signed up on E-Shopy.',
    );
  }

  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) {
    throw new PayzoAuthError(401, 'INVALID_CREDENTIALS', 'Incorrect password.');
  }

  const tokens = issueTokens(user);
  return { ...tokens, user: serializePayzoUser(user) };
}

/**
 * Authenticates against E-Shopy (`ornate_auth.customers`) and mirrors/stores
 * the user details into Payzo's own `payzo_users` collection (`ornate_payzo.payzo_users`).
 */
export async function loginPayzoWithEshopy(input: { identifier: string; password: string }) {
  const identifier = input.identifier.trim();
  const password = input.password;
  if (!identifier || !password) {
    throw new PayzoAuthError(400, 'INVALID_INPUT', 'E-Shopy mobile/email and password are required.');
  }

  if (mongoose.connection.readyState !== 1) {
    throw new PayzoAuthError(
      503,
      'DB_UNAVAILABLE',
      'Database connection is unavailable. Configure MONGODB_URI to use E-Shopy login.',
    );
  }

  const digits = normalizeMobile(identifier);
  const escaped = identifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const or: Record<string, unknown>[] = [
    { email: identifier.toLowerCase() },
    { username: identifier },
    { mobileNumber: identifier },
    { phone: identifier },
    { customerId: new RegExp(`^${escaped}$`, 'i') },
  ];
  if (digits.length === 10) {
    or.push({ mobileNumber: digits }, { phone: digits }, { username: digits });
  }

  const authDb = getAuthDb();
  const eshopyUser = await authDb.collection('customers').findOne({ $or: or });
  if (!eshopyUser || eshopyUser.isActive === false) {
    throw new PayzoAuthError(
      401,
      'INVALID_CREDENTIALS',
      'No active E-Shopy account found with those details.',
    );
  }

  const match = await bcrypt.compare(password, String(eshopyUser.passwordHash || ''));
  if (!match) {
    throw new PayzoAuthError(401, 'INVALID_CREDENTIALS', 'Incorrect E-Shopy password.');
  }

  const unifiedId = String(eshopyUser.customerId || eshopyUser.customer_id || eshopyUser._id).trim();
  const cleanEmail = String(eshopyUser.email || '').trim().toLowerCase();
  const cleanMobile = normalizeMobile(eshopyUser.mobileNumber || eshopyUser.phone || eshopyUser.username);
  const cleanName = String(eshopyUser.fullName || eshopyUser.name || 'E-Shopy User').trim();

  let payzoUser = await PayzoUser.findOne({
    $or: [
      { linkedEshopyCustomerId: unifiedId },
      ...(cleanEmail ? [{ email: cleanEmail }] : []),
      ...(cleanMobile.length === 10 ? [{ mobileNumber: cleanMobile }] : []),
    ],
  });

  if (payzoUser) {
    payzoUser.linkedEshopyCustomerId = unifiedId;
    payzoUser.authSource = 'eshopy';
    payzoUser.name = cleanName;
    payzoUser.fullName = cleanName;
    if (cleanEmail) payzoUser.email = cleanEmail;
    if (cleanMobile.length === 10) {
      payzoUser.mobileNumber = cleanMobile;
      payzoUser.phone = cleanMobile;
    }
    payzoUser.city = String(eshopyUser.city || payzoUser.city || '');
    payzoUser.state = String(eshopyUser.state || payzoUser.state || '');
    payzoUser.pincode = String(eshopyUser.pincode || payzoUser.pincode || '');
    payzoUser.avatar = (eshopyUser.avatar || eshopyUser.profilePicture || payzoUser.avatar || null) as string | null;
    payzoUser.passwordHash = String(eshopyUser.passwordHash || payzoUser.passwordHash);
    await payzoUser.save();
  } else {
    const customerId = unifiedId || (await generateNextPayzoCustomerId());
    payzoUser = await PayzoUser.create({
      customerId,
      name: cleanName,
      fullName: cleanName,
      email: cleanEmail || `${cleanMobile || Date.now()}@eshopy.payzo.in`,
      mobileNumber: cleanMobile,
      phone: cleanMobile,
      passwordHash: String(eshopyUser.passwordHash || ''),
      role: 'customer',
      authSource: 'eshopy',
      linkedEshopyCustomerId: unifiedId,
      referralCode: eshopyUser.referralCode ? String(eshopyUser.referralCode) : null,
      referralName: eshopyUser.referralName ? String(eshopyUser.referralName) : null,
      referralType: eshopyUser.referralType ? String(eshopyUser.referralType) : null,
      country: String(eshopyUser.country || 'India'),
      state: String(eshopyUser.state || ''),
      city: String(eshopyUser.city || ''),
      pincode: String(eshopyUser.pincode || ''),
      avatar: (eshopyUser.avatar || eshopyUser.profilePicture || null) as string | null,
      walletBalancePaise: 0,
      preferredPayment: 'razorpay',
      savedBillers: [],
      isActive: true,
    });
  }

  log.info({ customerId: payzoUser.customerId, unifiedId }, 'E-Shopy user synced to payzo_users');
  const tokens = issueTokens(payzoUser);
  return { ...tokens, user: serializePayzoUser(payzoUser) };
}

export async function refreshPayzoSession(refreshToken: string) {
  let payload: { userId: string };
  try {
    payload = verifyPayzoRefreshToken(refreshToken);
  } catch {
    throw new PayzoAuthError(401, 'INVALID_REFRESH', 'Session expired. Please sign in again.');
  }

  const user = await PayzoUser.findById(payload.userId);
  if (!user || !user.isActive) {
    throw new PayzoAuthError(401, 'USER_NOT_FOUND', 'User account not found.');
  }

  const tokens = issueTokens(user);
  return { ...tokens, user: serializePayzoUser(user) };
}
