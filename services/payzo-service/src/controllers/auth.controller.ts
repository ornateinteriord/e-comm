import { Request, Response } from 'express';
import { z } from 'zod';
import { PayzoUser, serializePayzoUser } from '../models/PayzoUser.model.js';
import {
  loginPayzoUser,
  loginPayzoWithEshopy,
  PayzoAuthError,
  refreshPayzoSession,
  registerPayzoUser,
} from '../services/auth.service.js';

const registerSchema = z.object({
  name: z.string().min(2),
  mobileNumber: z.string().min(10),
  email: z.string().email().optional().or(z.literal('')),
  password: z.string().min(6),
  city: z.string().optional(),
});

const loginSchema = z.object({
  identifier: z.string().min(1),
  password: z.string().min(1),
});

function handleAuthError(res: Response, err: unknown) {
  if (err instanceof PayzoAuthError) {
    res.status(err.statusCode).json({
      success: false,
      error: { code: err.code, message: err.message },
    });
    return;
  }
  const msg = err instanceof Error ? err.message : 'Authentication failed.';
  res.status(500).json({ success: false, error: { code: 'AUTH_ERROR', message: msg } });
}

export async function registerController(req: Request, res: Response): Promise<void> {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid registration details.' },
      });
      return;
    }
    const data = await registerPayzoUser(parsed.data);
    res.status(201).json({ success: true, data });
  } catch (err) {
    handleAuthError(res, err);
  }
}

export async function loginController(req: Request, res: Response): Promise<void> {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Identifier and password are required.' },
      });
      return;
    }
    const data = await loginPayzoUser(parsed.data);
    res.json({ success: true, data });
  } catch (err) {
    handleAuthError(res, err);
  }
}

export async function loginWithEshopyController(req: Request, res: Response): Promise<void> {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'E-Shopy mobile/email and password are required.' },
      });
      return;
    }
    const data = await loginPayzoWithEshopy(parsed.data);
    res.json({ success: true, data, message: 'Signed in with your E-Shopy account.' });
  } catch (err) {
    handleAuthError(res, err);
  }
}

export async function refreshController(req: Request, res: Response): Promise<void> {
  try {
    const refreshToken = String(req.body?.refreshToken ?? '').trim();
    if (!refreshToken) {
      res.status(401).json({
        success: false,
        error: { code: 'REFRESH_REQUIRED', message: 'Refresh token is required.' },
      });
      return;
    }
    const data = await refreshPayzoSession(refreshToken);
    res.json({ success: true, data });
  } catch (err) {
    handleAuthError(res, err);
  }
}

export async function getMeController(req: Request, res: Response): Promise<void> {
  const user = await PayzoUser.findById(req.payzoUser!.userId).lean();
  if (!user) {
    res.status(404).json({ success: false, error: { code: 'USER_NOT_FOUND', message: 'User not found.' } });
    return;
  }
  res.json({ success: true, data: { user: serializePayzoUser(user) } });
}

export async function updateMeController(req: Request, res: Response): Promise<void> {
  const { name, email, city, preferredPayment } = req.body ?? {};
  const patch: Record<string, unknown> = {};
  if (typeof name === 'string' && name.trim().length >= 2) {
    patch.name = name.trim();
    patch.fullName = name.trim();
  }
  if (typeof email === 'string' && email.trim().includes('@')) {
    patch.email = email.trim().toLowerCase();
  }
  if (typeof city === 'string') {
    patch.city = city.trim();
  }
  if (preferredPayment === 'razorpay' || preferredPayment === 'wallet') {
    patch.preferredPayment = preferredPayment;
  }

  const user = await PayzoUser.findByIdAndUpdate(
    req.payzoUser!.userId,
    { $set: patch },
    { new: true },
  ).lean();

  if (!user) {
    res.status(404).json({ success: false, error: { code: 'USER_NOT_FOUND', message: 'User not found.' } });
    return;
  }
  res.json({ success: true, data: { user: serializePayzoUser(user) } });
}

export async function addSavedBillerController(req: Request, res: Response): Promise<void> {
  const { nickname, category, billerOrOperator, operatorCode, circleCode, accountNumber, extraParams } =
    req.body ?? {};
  if (!nickname?.trim() || !billerOrOperator?.trim() || !accountNumber?.trim()) {
    res.status(400).json({
      success: false,
      error: { code: 'INVALID_INPUT', message: 'Nickname, operator/biller, and account number are required.' },
    });
    return;
  }

  const biller = {
    id: `sb-${Date.now()}`,
    nickname: String(nickname).trim(),
    category: String(category || 'utility').trim(),
    billerOrOperator: String(billerOrOperator).trim(),
    operatorCode: operatorCode ? String(operatorCode).trim() : undefined,
    circleCode: circleCode ? String(circleCode).trim() : undefined,
    accountNumber: String(accountNumber).trim(),
    extraParams,
  };

  const user = await PayzoUser.findByIdAndUpdate(
    req.payzoUser!.userId,
    { $push: { savedBillers: biller } },
    { new: true },
  ).lean();

  if (!user) {
    res.status(404).json({ success: false, error: { code: 'USER_NOT_FOUND', message: 'User not found.' } });
    return;
  }

  res.status(201).json({ success: true, data: { biller, user: serializePayzoUser(user) } });
}

export async function removeSavedBillerController(req: Request, res: Response): Promise<void> {
  const billerId = String(req.params.id ?? '').trim();
  const user = await PayzoUser.findByIdAndUpdate(
    req.payzoUser!.userId,
    { $pull: { savedBillers: { id: billerId } } },
    { new: true },
  ).lean();

  if (!user) {
    res.status(404).json({ success: false, error: { code: 'USER_NOT_FOUND', message: 'User not found.' } });
    return;
  }
  res.json({ success: true, data: { user: serializePayzoUser(user) } });
}
