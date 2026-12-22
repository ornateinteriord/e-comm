import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import {
  BrandName,
  generateNextBrandCustomerId,
  getAuthDb,
  getBrandCustomersCollection,
  serializeBrandCustomer,
} from '../utils/brand-db.js';
import { BrandTargetRole, lookupBrandReferral } from '../utils/brand-referral.js';
import {
  extractRefreshToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/jwt.js';
import { createLogger } from '@ornate/logger';

const log = createLogger('brand-auth');
const BCRYPT_ROUNDS = Number(process.env.BCRYPT_ROUNDS ?? 12);

function parseBrand(raw: unknown): BrandName | null {
  const s = String(raw || '').toLowerCase();
  if (s === 'vaygo') return 'vaygo';
  if (s === 'odotaxi') return 'odotaxi';
  return null;
}

function normalizeMobile(raw: unknown): string {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function issueBrandTokens(userId: string, email: string) {
  const accessToken = signAccessToken({ userId, email, role: 'customer' });
  const refreshToken = signRefreshToken({ userId });
  return { accessToken, refreshToken };
}

/**
 * GET/POST /api/v1/:brand/auth/verify-referral
 */
export async function verifyBrandReferral(req: Request, res: Response): Promise<void> {
  try {
    const brand = parseBrand(req.params.brand);
    if (!brand) {
      res.status(400).json({ success: false, error: { code: 'INVALID_BRAND', message: 'Invalid app brand.' } });
      return;
    }

    const code = String(req.query.code || req.body?.code || '').trim();
    const rawRole = String(req.query.targetRole || req.body?.targetRole || 'customer').toLowerCase();
    const targetRole: BrandTargetRole = rawRole === 'partner' ? 'partner' : 'customer';

    const result = await lookupBrandReferral({ code, brand, targetRole });
    if (!result.valid) {
      const status = result.errorCode === 'INVALID_REFERRAL_CODE' ? 404 : 422;
      res.status(status).json({
        success: false,
        error: {
          code: result.errorCode || 'INVALID_REFERRAL_CODE',
          message: result.message || 'Invalid referral code.',
        },
      });
      return;
    }

    res.json({
      success: true,
      data: {
        valid: true,
        referralCode: result.referralCode,
        referralName: result.referralName,
        referralType: result.referralType,
        label: result.label,
      },
    });
  } catch (err) {
    log.error({ err }, 'Brand referral verification failed');
    res.status(500).json({ success: false, error: { code: 'VERIFY_FAILED', message: 'Could not verify sponsor code.' } });
  }
}

/**
 * POST /api/v1/:brand/auth/register
 * Registers a VayGo or ODOO Taxi customer inside their own separate DB (vaygo_db / odotaxi_db).
 * Sponsor/referral code is MANDATORY; stores sponsor attribution ONLY (no vendor propagation, no rewards).
 */
export async function registerBrandCustomer(req: Request, res: Response): Promise<void> {
  try {
    const brand = parseBrand(req.params.brand);
    if (!brand) {
      res.status(400).json({ success: false, error: { code: 'INVALID_BRAND', message: 'Invalid app brand.' } });
      return;
    }

    const rawName = String(req.body?.fullName || req.body?.name || '').trim();
    const cleanMobile = normalizeMobile(req.body?.mobileNumber || req.body?.phone);
    const cleanEmail = String(
      req.body?.email || `${cleanMobile}@customer.${brand === 'vaygo' ? 'vaygo.biz' : 'odootaxi.com'}`,
    )
      .trim()
      .toLowerCase();
    const password = String(req.body?.password || '');
    const rawRefCode = String(req.body?.referralCode || '').trim();

    if (!rawRefCode) {
      res.status(422).json({
        success: false,
        error: { code: 'REFERRAL_REQUIRED', message: 'Sponsor / Referral code or mobile number is mandatory.' },
      });
      return;
    }
    if (rawName.length < 2) {
      res.status(422).json({
        success: false,
        error: { code: 'INVALID_NAME', message: 'Full name must be at least 2 characters.' },
      });
      return;
    }
    if (cleanMobile.length !== 10) {
      res.status(422).json({
        success: false,
        error: { code: 'INVALID_MOBILE', message: 'Enter a valid 10-digit mobile number.' },
      });
      return;
    }
    if (password.length < 6) {
      res.status(422).json({
        success: false,
        error: { code: 'INVALID_PASSWORD', message: 'Password must be at least 6 characters.' },
      });
      return;
    }

    const col = getBrandCustomersCollection(brand);
    const [refResult, existing] = await Promise.all([
      lookupBrandReferral({ code: rawRefCode, brand, targetRole: 'customer' }),
      col.findOne({ $or: [{ mobileNumber: cleanMobile }, { phone: cleanMobile }, { email: cleanEmail }] }),
    ]);

    if (!refResult.valid) {
      res.status(422).json({
        success: false,
        error: {
          code: refResult.errorCode || 'INVALID_REFERRAL_CODE',
          message: refResult.message || 'Invalid sponsor / referral code.',
        },
      });
      return;
    }

    if (existing) {
      res.status(409).json({
        success: false,
        error: {
          code: 'USER_EXISTS',
          message: `An account with this ${existing.email === cleanEmail ? 'email' : 'mobile number'} already exists.`,
        },
      });
      return;
    }

    const [customerId, passwordHash] = await Promise.all([
      generateNextBrandCustomerId(brand),
      bcrypt.hash(password, BCRYPT_ROUNDS),
    ]);

    const now = new Date();
    const doc = {
      _id: new mongoose.Types.ObjectId(),
      customerId,
      name: rawName,
      fullName: rawName,
      email: cleanEmail,
      mobileNumber: cleanMobile,
      phone: cleanMobile,
      passwordHash,
      role: 'customer' as const,
      authSource: 'native' as const,
      linkedEshopyCustomerId: null,
      referralCode: refResult.referralCode || rawRefCode,
      referralName: refResult.referralName || 'Sponsor',
      referralType: refResult.referralType || null,
      country: String(req.body?.country || 'India').trim(),
      state: String(req.body?.state || '').trim(),
      city: String(req.body?.city || '').trim(),
      pincode: String(req.body?.pincode || '').trim(),
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    await col.insertOne(doc);
    const tokens = issueBrandTokens(String(doc._id), doc.email);

    res.status(201).json({
      success: true,
      data: {
        ...tokens,
        user: serializeBrandCustomer(doc),
      },
    });
  } catch (err) {
    log.error({ err }, 'Brand customer registration failed');
    res.status(500).json({ success: false, error: { code: 'REGISTER_FAILED', message: 'Registration failed.' } });
  }
}

/**
 * POST /api/v1/:brand/auth/login
 * Authenticates against vaygo_db.customers or odotaxi_db.customers.
 */
export async function loginBrandCustomer(req: Request, res: Response): Promise<void> {
  try {
    const brand = parseBrand(req.params.brand);
    if (!brand) {
      res.status(400).json({ success: false, error: { code: 'INVALID_BRAND', message: 'Invalid app brand.' } });
      return;
    }

    const identifier = String(req.body?.identifier || req.body?.mobileNumber || req.body?.email || '').trim();
    const password = String(req.body?.password || '');
    if (!identifier || !password) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'Mobile/email and password are required.' },
      });
      return;
    }

    const digits = normalizeMobile(identifier);
    const or: Record<string, unknown>[] = [
      { email: identifier.toLowerCase() },
      { mobileNumber: identifier },
      { phone: identifier },
      { customerId: new RegExp(`^${identifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
      { linkedEshopyCustomerId: new RegExp(`^${identifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
    ];
    if (digits.length === 10) {
      or.push({ mobileNumber: digits }, { phone: digits });
    }

    const col = getBrandCustomersCollection(brand);
    const user = await col.findOne({ $or: or });
    if (!user || user.isActive === false) {
      res.status(401).json({
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials or account not found. Try "Login with E-Shopy Account" if you signed up on E-Shopy.' },
      });
      return;
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      res.status(401).json({
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Incorrect password.' },
      });
      return;
    }

    const tokens = issueBrandTokens(String(user._id), user.email);
    res.json({
      success: true,
      data: {
        ...tokens,
        user: serializeBrandCustomer(user),
      },
    });
  } catch (err) {
    log.error({ err }, 'Brand customer login failed');
    res.status(500).json({ success: false, error: { code: 'LOGIN_FAILED', message: 'Login failed.' } });
  }
}

/**
 * POST /api/v1/:brand/auth/login-eshopy
 * Authenticates via E-Shopy credentials (ornate_auth.customers), mirrors/links into vaygo_db / odotaxi_db
 * using the SAME UNIFIED E-Shopy customerId as referralSelfCode, and issues a brand session JWT.
 */
export async function loginBrandWithEshopy(req: Request, res: Response): Promise<void> {
  try {
    const brand = parseBrand(req.params.brand);
    if (!brand) {
      res.status(400).json({ success: false, error: { code: 'INVALID_BRAND', message: 'Invalid app brand.' } });
      return;
    }

    const identifier = String(req.body?.identifier || req.body?.mobileNumber || req.body?.email || '').trim();
    const password = String(req.body?.password || '');
    if (!identifier || !password) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'E-Shopy mobile/email and password are required.' },
      });
      return;
    }

    const digits = normalizeMobile(identifier);
    const or: Record<string, unknown>[] = [
      { email: identifier.toLowerCase() },
      { username: identifier },
      { mobileNumber: identifier },
      { phone: identifier },
      { customerId: new RegExp(`^${identifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
    ];
    if (digits.length === 10) {
      or.push({ mobileNumber: digits }, { phone: digits }, { username: digits });
    }

    const authDb = getAuthDb();
    const eshopyUser = await authDb.collection('customers').findOne({ $or: or });
    if (!eshopyUser || eshopyUser.isActive === false) {
      res.status(401).json({
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'No active E-Shopy account found with those details.' },
      });
      return;
    }

    const match = await bcrypt.compare(password, String(eshopyUser.passwordHash || ''));
    if (!match) {
      res.status(401).json({
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Incorrect E-Shopy password.' },
      });
      return;
    }

    const unifiedId = String(eshopyUser.customerId || eshopyUser.customer_id || eshopyUser._id).trim();
    const cleanEmail = String(eshopyUser.email || '').trim().toLowerCase();
    const cleanMobile = normalizeMobile(eshopyUser.mobileNumber || eshopyUser.phone || eshopyUser.username);
    const cleanName = String(eshopyUser.fullName || eshopyUser.name || 'E-Shopy User').trim();

    const col = getBrandCustomersCollection(brand);
    const existingBrandUser = await col.findOne({
      $or: [
        { linkedEshopyCustomerId: unifiedId },
        ...(cleanEmail ? [{ email: cleanEmail }] : []),
        ...(cleanMobile.length === 10 ? [{ mobileNumber: cleanMobile }] : []),
      ],
    });

    const now = new Date();
    let finalDoc = existingBrandUser;

    if (existingBrandUser) {
      await col.updateOne(
        { _id: existingBrandUser._id },
        {
          $set: {
            linkedEshopyCustomerId: unifiedId,
            authSource: 'eshopy',
            name: cleanName,
            fullName: cleanName,
            city: eshopyUser.city || existingBrandUser.city || '',
            state: eshopyUser.state || existingBrandUser.state || '',
            pincode: eshopyUser.pincode || existingBrandUser.pincode || '',
            avatar: eshopyUser.avatar || eshopyUser.profilePicture || existingBrandUser.avatar || null,
            passwordHash: String(eshopyUser.passwordHash || existingBrandUser.passwordHash),
            updatedAt: now,
          },
        },
      );
      finalDoc = await col.findOne({ _id: existingBrandUser._id });
    } else {
      const newDoc = {
        _id: new mongoose.Types.ObjectId(),
        customerId: unifiedId, // same unified ID
        name: cleanName,
        fullName: cleanName,
        email: cleanEmail,
        mobileNumber: cleanMobile,
        phone: cleanMobile,
        passwordHash: String(eshopyUser.passwordHash || ''),
        role: 'customer' as const,
        authSource: 'eshopy' as const,
        linkedEshopyCustomerId: unifiedId,
        referralCode: eshopyUser.referralCode || null,
        referralName: eshopyUser.referralName || null,
        referralType: eshopyUser.referralType === 'vendor' ? ('vendor' as const) : ('eshopy_customer' as const),
        country: eshopyUser.country || 'India',
        state: eshopyUser.state || '',
        city: eshopyUser.city || '',
        pincode: eshopyUser.pincode || '',
        avatar: eshopyUser.avatar || eshopyUser.profilePicture || null,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };
      await col.insertOne(newDoc);
      finalDoc = newDoc;
    }

    const tokens = issueBrandTokens(String(finalDoc!._id), finalDoc!.email);
    res.json({
      success: true,
      data: {
        ...tokens,
        user: serializeBrandCustomer(finalDoc!),
      },
      message: 'Signed in with your E-Shopy account.',
    });
  } catch (err) {
    log.error({ err }, 'Login with E-Shopy failed');
    res.status(500).json({ success: false, error: { code: 'LOGIN_FAILED', message: 'Could not sign in with E-Shopy account.' } });
  }
}

/**
 * POST /api/v1/:brand/auth/refresh
 */
export async function refreshBrandCustomer(req: Request, res: Response): Promise<void> {
  try {
    const brand = parseBrand(req.params.brand);
    const token = extractRefreshToken(req, ['refreshToken', `${brand || ''}RefreshToken`]);
    if (!brand || !token) {
      res.status(401).json({ success: false, error: { code: 'REFRESH_REQUIRED', message: 'Refresh token required.' } });
      return;
    }
    const decoded = verifyRefreshToken(token);
    if (!decoded?.userId || !mongoose.Types.ObjectId.isValid(decoded.userId)) {
      res.status(401).json({ success: false, error: { code: 'INVALID_REFRESH', message: 'Session expired. Please sign in again.' } });
      return;
    }
    const col = getBrandCustomersCollection(brand);
    const user = await col.findOne({ _id: new mongoose.Types.ObjectId(decoded.userId) });
    if (!user || user.isActive === false) {
      res.status(401).json({ success: false, error: { code: 'INVALID_REFRESH', message: 'Account not active.' } });
      return;
    }
    const tokens = issueBrandTokens(String(user._id), String(user.email || ''));
    res.json({
      success: true,
      data: {
        ...tokens,
        user: serializeBrandCustomer(user),
      },
    });
  } catch {
    res.status(401).json({ success: false, error: { code: 'INVALID_REFRESH', message: 'Session expired. Please sign in again.' } });
  }
}

/**
 * GET /api/v1/:brand/auth/me
 */
export async function getBrandMe(req: Request, res: Response): Promise<void> {
  try {
    const brand = parseBrand(req.params.brand);
    if (!brand || !req.user?.userId || !mongoose.Types.ObjectId.isValid(req.user.userId)) {
      res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Sign in required.' } });
      return;
    }
    const col = getBrandCustomersCollection(brand);
    const user = await col.findOne({ _id: new mongoose.Types.ObjectId(req.user.userId) });
    if (!user) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'User not found.' } });
      return;
    }
    res.json({ success: true, data: serializeBrandCustomer(user) });
  } catch (err) {
    log.error({ err }, 'Get brand me failed');
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: 'Could not fetch profile.' } });
  }
}
