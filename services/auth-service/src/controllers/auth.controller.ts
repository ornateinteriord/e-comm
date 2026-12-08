import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { Customer, generateNextCustomerId } from '../models/customer.model.js';
import { Admin } from '../models/admin.model.js';
import { AuditLog } from '../models/audit-log.model.js';
import { lookupReferralCode, applyReferralRewards } from '../utils/referral.js';
import { triggerCustomerWelcomeNotification } from '../utils/welcome-notification.js';
import { buildDateRangeCondition } from '../utils/date-filter.js';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  setRefreshCookie,
  clearRefreshCookie,
  extractRefreshToken,
} from '../utils/jwt.js';
import { createLogger } from '@ornate/logger';

const log = createLogger('auth-controller');
const BCRYPT_ROUNDS = Number(process.env.BCRYPT_ROUNDS ?? 12);

const ADMIN_ROLES = [
  'admin',
  'super_admin',
  'catalog_manager',
  'inventory_manager',
  'order_manager',
  'finance_manager',
  'support',
];

export function getClientType(req: Request): 'admin' | 'storefront' {
  const header = String(req.headers['x-client-type'] || '').trim().toLowerCase();
  if (header === 'admin') return 'admin';
  if (header === 'storefront') return 'storefront';

  const origin = String(req.headers['origin'] || req.headers['referer'] || '');
  if (origin.includes(':5174') || origin.includes('admin.') || origin.includes('-admin')) {
    return 'admin';
  }
  return 'storefront';
}

// GET/POST /api/v1/auth/verify-referral?code=:code
export async function verifyReferral(req: Request, res: Response): Promise<void> {
  const code = String(req.query.code || req.body?.code || '').trim();
  if (!code) {
    res.status(400).json({
      success: false,
      error: { code: 'INVALID_INPUT', message: 'Referral code is required.' },
    });
    return;
  }

  const result = await lookupReferralCode(code);
  if (!result.valid) {
    res.status(404).json({
      success: false,
      error: { code: 'INVALID_REFERRAL_CODE', message: result.message || 'Invalid referral code.' },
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
      vendor_id: result.vendor_id ?? null,
      vendor_name: result.vendor_name ?? null,
      member_code: result.referralType === 'vendor' ? (result.member_code ?? result.vendor_id ?? null) : null,
    },
  });
}

// POST /api/v1/auth/register
export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const {
      referralCode,
      fullName,
      name,
      email,
      mobileNumber,
      phone,
      password,
      country,
      state,
      city,
      pincode,
      gender,
    } = req.body;

    const rawRefCode = String(referralCode || '').trim();
    if (!rawRefCode) {
      res.status(422).json({
        success: false,
        error: { code: 'REFERRAL_REQUIRED', message: 'A valid referral code is mandatory to create an account.' },
      });
      return;
    }

    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanMobile = String(mobileNumber || phone || '').trim();
    const cleanName = String(fullName || name || '').trim();
    const username = cleanMobile; // username = mobilenumber

    if (!cleanEmail || !cleanMobile || !password || !cleanName) {
      res.status(422).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Full name, email, mobile number, and password are required.' },
      });
      return;
    }

    // Verify referral code and check duplicate customer in parallel
    const [refResult, existing] = await Promise.all([
      lookupReferralCode(rawRefCode),
      Customer.findOne({
        $or: [
          { email: cleanEmail },
          { mobileNumber: cleanMobile },
          { phone: cleanMobile },
          { username },
        ],
      })
        .select('email')
        .lean(),
    ]);

    if (!refResult.valid) {
      res.status(422).json({
        success: false,
        error: { code: 'INVALID_REFERRAL_CODE', message: refResult.message || 'Invalid referral code.' },
      });
      return;
    }

    if (existing) {
      const matchField = existing.email === cleanEmail ? 'email' : 'mobile number';
      res.status(409).json({
        success: false,
        error: { code: 'USER_EXISTS', message: `An account with this ${matchField} already exists.` },
      });
      return;
    }

    const verificationToken = crypto.randomBytes(32).toString('hex');
    const [passwordHash, customerId] = await Promise.all([
      bcrypt.hash(password, BCRYPT_ROUNDS),
      generateNextCustomerId(),
    ]);

    // Determine vendor attribution based on referralType
    let vendor_id: string | null = null;
    let vendor_name: string | null = null;

    if (refResult.referralType === 'vendor') {
      // Referred by vendor: store vendor id & name in both referralCode/referralName AND vendor_id/vendor_name
      vendor_id = refResult.vendor_id || refResult.referralCode || rawRefCode;
      vendor_name = refResult.vendor_name || refResult.referralName || 'Vendor';
    } else if (refResult.referralType === 'customer') {
      // Referred by another customer (e.g. customer-B refers customer-A):
      // customer-B's vendor details are stored in customer-A's vendor, while referralCode/name are customer-B's
      vendor_id = refResult.vendor_id || null;
      vendor_name = refResult.vendor_name || null;
    }

    const customer = await Customer.create({
      customerId,
      customer_id: customerId,
      name: cleanName,
      fullName: cleanName,
      email: cleanEmail,
      mobileNumber: cleanMobile,
      phone: cleanMobile,
      username,
      passwordHash,
      role: 'customer',
      referralCode: refResult.referralCode || rawRefCode,
      referralName: refResult.referralName || 'Referral',
      referralType: refResult.referralType || 'vendor',
      vendor_id,
      vendor_name,
      country: country || 'India',
      state: state || '',
      city: city || '',
      pincode: pincode || '',
      gender: gender || 'prefer_not_to_say',
      emailVerificationToken: crypto.createHash('sha256').update(verificationToken).digest('hex'),
      emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
      isActive: true,
      emailVerified: false,
    });

    // Apply level and token increments for vendor and referring customer
    await applyReferralRewards({
      referralType: customer.referralType || refResult.referralType || 'vendor',
      referralCode: customer.referralCode || rawRefCode,
      referralName: customer.referralName || refResult.referralName,
      vendor_id: customer.vendor_id,
      vendor_name: customer.vendor_name,
      newCustomerId: customer._id.toString(),
      newCustomerCode: customer.customerId || customer._id.toString(),
      newCustomerName: customer.fullName || customer.name,
      newCustomerEmail: customer.email,
      newCustomerMobile: customer.mobileNumber || customer.phone,
    });

    const accessToken = signAccessToken({ userId: customer.id, email: customer.email, role: customer.role });
    const refreshToken = signRefreshToken({ userId: customer.id });
    clearRefreshCookie(res, undefined, req);
    setRefreshCookie(res, refreshToken, 'customerRefreshToken', req);

    await AuditLog.create({
      action: 'auth.register',
      actorId: customer.id,
      actorRole: customer.role,
      targetModel: 'Customer',
      targetId: customer.id,
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });

    // Fire welcome email & WhatsApp notification (non-blocking)
    triggerCustomerWelcomeNotification(customer);

    res.status(201).json({
      success: true,
      data: {
        accessToken,
        refreshToken,
        user: {
          id: customer.id,
          customerId: customer.customerId,
          email: customer.email,
          name: customer.name,
          fullName: customer.fullName,
          username: customer.username,
          mobileNumber: customer.mobileNumber,
          phone: customer.phone,
          role: customer.role,
          level: customer.level ?? 0,
          token: customer.token ?? 0,
          referralCode: customer.referralCode,
          referralName: customer.referralName,
          referralType: customer.referralType,
          vendor_id: customer.vendor_id,
          vendor_name: customer.vendor_name,
          avatar: customer.avatar || customer.profilePicture,
          profilePicture: customer.profilePicture || customer.avatar,
          emailVerified: customer.emailVerified ?? customer.isEmailVerified ?? false,
          isEmailVerified: customer.isEmailVerified ?? customer.emailVerified ?? false,
          country: customer.country,
          state: customer.state,
          city: customer.city,
          pincode: customer.pincode,
          gender: customer.gender,
          walletBalance: customer.walletBalance ?? 0,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/v1/auth/login
export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { email, username, mobileNumber, password } = req.body;
    const clientType = getClientType(req);
    const identifier = String(mobileNumber || username || email || '').trim();

    if (!identifier || !password) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'Mobile number or username and password are required.' },
      });
      return;
    }

    // 1. ADMIN PORTAL LOGIN: authenticate against dedicated admins collection
    if (clientType === 'admin') {
      const admin = await Admin.findOne({
        $or: [
          { email: identifier.toLowerCase() },
          { username: identifier.toLowerCase() },
          { mobileNumber: identifier },
          { phone: identifier },
        ],
      }).select('+passwordHash');

      if (!admin || !admin.isActive) {
        // Check if a customer tried to log into admin portal
        const isCust = await Customer.findOne({
          $or: [
            { email: identifier.toLowerCase() },
            { username: identifier },
            { mobileNumber: identifier },
            { phone: identifier },
          ],
        })
          .select('_id')
          .lean();
        if (isCust) {
          clearRefreshCookie(res);
          res.status(403).json({
            success: false,
            error: {
              code: 'CUSTOMER_ACCESS_RESTRICTED',
              message: 'Customer accounts cannot access the Admin Portal.',
            },
          });
          return;
        }

        res.status(401).json({
          success: false,
          error: { code: 'INVALID_CREDENTIALS', message: 'Invalid admin credentials or account inactive.' },
        });
        return;
      }

      const valid = await bcrypt.compare(password, admin.passwordHash);
      if (!valid) {
        res.status(401).json({
          success: false,
          error: { code: 'INVALID_CREDENTIALS', message: 'Invalid admin credentials.' },
        });
        return;
      }

      clearRefreshCookie(res, 'customerRefreshToken', req);
      clearRefreshCookie(res, 'refreshToken', req);

      const accessToken = signAccessToken({ userId: admin.id, email: admin.email, role: admin.role });
      const refreshToken = signRefreshToken({ userId: admin.id });
      setRefreshCookie(res, refreshToken, 'adminRefreshToken', req);

      await AuditLog.create({
        action: 'auth.login',
        actorId: admin.id,
        actorRole: admin.role,
        targetModel: 'Admin',
        targetId: admin.id,
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      });

      res.json({
        success: true,
        data: {
          accessToken,
          refreshToken,
          user: {
            id: admin.id,
            email: admin.email,
            name: admin.name,
            fullName: admin.fullName || admin.name,
            username: admin.username,
            role: admin.role,
            avatar: admin.avatar || admin.profilePicture,
            profilePicture: admin.profilePicture || admin.avatar,
            emailVerified: admin.emailVerified ?? true,
            isEmailVerified: admin.emailVerified ?? true,
          },
        },
      });
      return;
    }

    // 2. STOREFRONT LOGIN: verify admin accounts cannot log in via storefront
    const adminCheck = await Admin.findOne({
      $or: [
        { email: identifier.toLowerCase() },
        { username: identifier.toLowerCase() },
        { mobileNumber: identifier },
        { phone: identifier },
      ],
    })
      .select('_id')
      .lean();
    if (adminCheck) {
      clearRefreshCookie(res);
      res.status(403).json({
        success: false,
        error: {
          code: 'ADMIN_ACCESS_RESTRICTED',
          message: 'Admin and staff accounts must log in via the Admin Portal, not the web storefront.',
        },
      });
      return;
    }

    // 3. Customer lookup in customers collection
    const customer = await Customer.findOne({
      $or: [
        { email: identifier.toLowerCase() },
        { username: identifier },
        { mobileNumber: identifier },
        { phone: identifier },
      ],
    }).select('+passwordHash');

    if (!customer || !customer.isActive) {
      res.status(401).json({
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials or account inactive.' },
      });
      return;
    }

    const valid = await bcrypt.compare(password, customer.passwordHash);
    if (!valid) {
      res.status(401).json({
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials.' },
      });
      return;
    }

    clearRefreshCookie(res, 'adminRefreshToken', req);
    clearRefreshCookie(res, 'refreshToken', req);

    const accessToken = signAccessToken({ userId: customer.id, email: customer.email, role: customer.role });
    const refreshToken = signRefreshToken({ userId: customer.id });
    setRefreshCookie(res, refreshToken, 'customerRefreshToken', req);

    await AuditLog.create({
      action: 'auth.login',
      actorId: customer.id,
      actorRole: customer.role,
      targetModel: 'Customer',
      targetId: customer.id,
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      success: true,
      data: {
        accessToken,
        refreshToken,
        user: {
          id: customer.id,
          customerId: customer.customerId,
          email: customer.email,
          name: customer.name,
          fullName: customer.fullName || customer.name,
          username: customer.username,
          mobileNumber: customer.mobileNumber || customer.phone,
          phone: customer.phone,
          role: customer.role,
          level: customer.level ?? 0,
          token: customer.token ?? 0,
          referralCode: customer.referralCode,
          referralName: customer.referralName,
          referralType: customer.referralType,
          vendor_id: customer.vendor_id,
          vendor_name: customer.vendor_name,
          avatar: customer.avatar || customer.profilePicture,
          profilePicture: customer.profilePicture || customer.avatar,
          emailVerified: customer.emailVerified ?? customer.isEmailVerified ?? false,
          isEmailVerified: customer.isEmailVerified ?? customer.emailVerified ?? false,
          country: customer.country,
          state: customer.state,
          city: customer.city,
          pincode: customer.pincode,
          gender: customer.gender,
          walletBalance: customer.walletBalance ?? 0,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/v1/auth/logout
export async function logout(req: Request, res: Response): Promise<void> {
  const clientType = getClientType(req);
  if (clientType === 'admin') {
    clearRefreshCookie(res, 'adminRefreshToken', req);
  } else {
    clearRefreshCookie(res, 'customerRefreshToken', req);
  }
  clearRefreshCookie(res, 'refreshToken', req);
  res.json({ success: true, data: null, message: 'Logged out successfully.' });
}

// POST /api/v1/auth/refresh
export async function refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const clientType = getClientType(req);

    const token = extractRefreshToken(
      req,
      clientType === 'admin'
        ? ['adminRefreshToken', 'refreshToken']
        : ['customerRefreshToken', 'refreshToken'],
    );

    if (!token) {
      res.status(401).json({
        success: false,
        error: { code: 'NO_REFRESH_TOKEN', message: 'Refresh token missing.' },
      });
      return;
    }

    let payload: { userId: string };
    try {
      payload = verifyRefreshToken(token);
    } catch {
      clearRefreshCookie(res, undefined, req);
      res.status(401).json({
        success: false,
        error: { code: 'INVALID_REFRESH_TOKEN', message: 'Invalid or expired refresh token.' },
      });
      return;
    }

    // Admin refresh session
    if (clientType === 'admin') {
      const admin = await Admin.findById(payload.userId);
      if (!admin || !admin.isActive) {
        clearRefreshCookie(res, 'adminRefreshToken', req);
        clearRefreshCookie(res, 'refreshToken', req);
        res.status(401).json({
          success: false,
          error: { code: 'USER_NOT_FOUND', message: 'Admin account not found or inactive.' },
        });
        return;
      }

      const accessToken = signAccessToken({ userId: admin.id, email: admin.email, role: admin.role });
      const newRefreshToken = signRefreshToken({ userId: admin.id });
      setRefreshCookie(res, newRefreshToken, 'adminRefreshToken', req);

      res.json({ success: true, data: { accessToken, refreshToken: newRefreshToken } });
      return;
    }

    // Customer refresh session
    const customer = await Customer.findById(payload.userId);
    if (!customer || !customer.isActive) {
      clearRefreshCookie(res, 'customerRefreshToken', req);
      clearRefreshCookie(res, 'refreshToken', req);
      res.status(401).json({
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'Customer account not found or inactive.' },
      });
      return;
    }

    const accessToken = signAccessToken({ userId: customer.id, email: customer.email, role: customer.role });
    const newRefreshToken = signRefreshToken({ userId: customer.id });
    setRefreshCookie(res, newRefreshToken, 'customerRefreshToken', req);

    res.json({ success: true, data: { accessToken, refreshToken: newRefreshToken } });
  } catch (err) {
    next(err);
  }
}

// GET /api/v1/auth/me
export async function getMe(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;
    const role = req.user!.role;

    // Admin user profile from admins collection
    if (ADMIN_ROLES.includes(role)) {
      const admin = await Admin.findById(userId);
      if (!admin) {
        res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Admin account not found.' },
        });
        return;
      }
      res.json({
        success: true,
        data: {
          id: admin.id,
          email: admin.email,
          name: admin.name,
          fullName: admin.fullName || admin.name,
          username: admin.username,
          role: admin.role,
          avatar: admin.avatar || admin.profilePicture,
          profilePicture: admin.profilePicture || admin.avatar,
          emailVerified: admin.emailVerified ?? true,
          isEmailVerified: admin.emailVerified ?? true,
        },
      });
      return;
    }

    // Customer user profile from customers collection
    const customer = await Customer.findById(userId);
    if (!customer) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Account not found.' },
      });
      return;
    }
    res.json({
      success: true,
      data: {
        id: customer.id,
        customerId: customer.customerId,
        email: customer.email,
        name: customer.name,
        fullName: customer.fullName || customer.name,
        username: customer.username,
        mobileNumber: customer.mobileNumber || customer.phone,
        phone: customer.phone,
        role: customer.role,
        level: customer.level ?? 0,
        token: customer.token ?? 0,
        avatar: customer.avatar || customer.profilePicture,
        profilePicture: customer.profilePicture || customer.avatar,
        emailVerified: customer.emailVerified ?? customer.isEmailVerified ?? false,
        isEmailVerified: customer.isEmailVerified ?? customer.emailVerified ?? false,
        referralCode: customer.referralCode,
        referralName: customer.referralName,
        referralType: customer.referralType,
        vendor_id: customer.vendor_id,
        vendor_name: customer.vendor_name,
        country: customer.country,
        state: customer.state,
        city: customer.city,
        pincode: customer.pincode,
        gender: customer.gender,
        walletBalance: customer.walletBalance ?? 0,
        createdAt: customer.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/v1/auth/forgot-password
export async function forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { email } = req.body;
    const customer = await Customer.findOne({ email });

    // Always return 200 to prevent email enumeration
    if (!customer) {
      res.json({
        success: true,
        data: null,
        message: 'If an account with that email exists, a reset link has been sent.',
      });
      return;
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    customer.resetPasswordToken = crypto.createHash('sha256').update(resetToken).digest('hex');
    customer.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await customer.save({ validateBeforeSave: false });

    if (process.env.NODE_ENV !== 'production') {
      log.debug({ resetToken }, 'Password reset token (dev only)');
    }

    res.json({
      success: true,
      data: null,
      message: 'If an account with that email exists, a reset link has been sent.',
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/v1/auth/reset-password
export async function resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { token, password } = req.body;
    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

    const customer = await Customer.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: new Date() },
    }).select('+resetPasswordToken +resetPasswordExpires');

    if (!customer) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_TOKEN', message: 'Password reset token is invalid or has expired.' },
      });
      return;
    }

    customer.passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    customer.resetPasswordToken = undefined;
    customer.resetPasswordExpires = undefined;
    await customer.save({ validateBeforeSave: false });

    await AuditLog.create({
      action: 'auth.reset_password',
      actorId: customer.id,
      actorRole: customer.role,
      targetModel: 'Customer',
      targetId: customer.id,
      ip: req.ip,
    });

    res.json({ success: true, data: null, message: 'Password reset successfully.' });
  } catch (err) {
    next(err);
  }
}

// GET /api/v1/admin/users — list all users/customers from unified collection
export async function listUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20)));
    const skip = (page - 1) * limit;
    const search = req.query.search as string | undefined;

    const filter = search
      ? {
          $or: [
            { name: { $regex: search, $options: 'i' } },
            { fullName: { $regex: search, $options: 'i' } },
            { email: { $regex: search, $options: 'i' } },
            { mobileNumber: { $regex: search, $options: 'i' } },
            { username: { $regex: search, $options: 'i' } },
          ],
        }
      : {};

    const [items, total] = await Promise.all([
      Customer.find(filter)
        .select('email name fullName username phone mobileNumber role referralCode referralName emailVerified isActive createdAt')
        .skip(skip)
        .limit(limit)
        .sort({ createdAt: -1 })
        .lean(),
      Customer.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: {
        items: items.map((c: any) => ({
          id: String(c._id),
          email: c.email,
          name: c.name,
          fullName: c.fullName || c.name,
          username: c.username,
          phone: c.phone || c.mobileNumber,
          mobileNumber: c.mobileNumber || c.phone,
          role: c.role,
          referralCode: c.referralCode,
          referralName: c.referralName,
          emailVerified: c.emailVerified,
          isActive: c.isActive,
          createdAt: c.createdAt,
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasNextPage: page * limit < total,
          hasPrevPage: page > 1,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/v1/admin/users/:id/role
export async function updateUserRole(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const { role } = req.body;

    const customer = await Customer.findByIdAndUpdate(id, { role }, { new: true });
    if (!customer) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Account not found.' },
      });
      return;
    }

    await AuditLog.create({
      action: 'admin.update_role',
      actorId: req.user!.userId,
      actorRole: req.user!.role,
      targetModel: 'Customer',
      targetId: id,
      after: { role },
      ip: req.ip,
    });

    res.json({ success: true, data: { id: customer.id, role: customer.role } });
  } catch (err) {
    next(err);
  }
}

// GET /api/v1/admin/audit-logs
export async function getAuditLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20)));
    const skip = (page - 1) * limit;
    const search = req.query.search ? String(req.query.search).trim() : '';
    const action = req.query.action ? String(req.query.action).trim() : '';
    const targetModel = req.query.targetModel ? String(req.query.targetModel).trim() : '';
    const dateRange = buildDateRangeCondition(req.query.dateFrom, req.query.dateTo);

    const filter: Record<string, unknown> = {};
    if (action && action !== 'all') filter.action = action;
    if (targetModel && targetModel !== 'all') filter.targetModel = targetModel;
    if (dateRange) filter.createdAt = dateRange;
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [
        { action: regex },
        { targetModel: regex },
        { targetId: regex },
        { actorId: regex },
        { actorRole: regex },
      ];
    }

    const [logs, total] = await Promise.all([
      AuditLog.find(filter).skip(skip).limit(limit).sort({ createdAt: -1 }).lean(),
      AuditLog.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: {
        items: logs,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasNextPage: page * limit < total,
          hasPrevPage: page > 1,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}
