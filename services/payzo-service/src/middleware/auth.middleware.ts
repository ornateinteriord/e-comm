import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { getPayzoConfig } from '../config/env.js';

export interface PayzoJwtPayload {
  userId: string;
  email: string;
  customerId: string;
  role: 'customer';
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      payzoUser?: PayzoJwtPayload;
    }
  }
}

export function signPayzoAccessToken(payload: PayzoJwtPayload): string {
  const cfg = getPayzoConfig();
  return jwt.sign(payload, cfg.jwtSecret, {
    expiresIn: cfg.jwtAccessExpiry as jwt.SignOptions['expiresIn'],
  });
}

export function signPayzoRefreshToken(payload: { userId: string }): string {
  const cfg = getPayzoConfig();
  return jwt.sign(payload, cfg.jwtRefreshSecret, {
    expiresIn: cfg.jwtRefreshExpiry as jwt.SignOptions['expiresIn'],
  });
}

export function verifyPayzoAccessToken(token: string): PayzoJwtPayload {
  const cfg = getPayzoConfig();
  return jwt.verify(token, cfg.jwtSecret) as PayzoJwtPayload;
}

export function verifyPayzoRefreshToken(token: string): { userId: string } {
  const cfg = getPayzoConfig();
  return jwt.verify(token, cfg.jwtRefreshSecret) as { userId: string };
}

export function attachPayzoUser(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    if (token) {
      try {
        req.payzoUser = verifyPayzoAccessToken(token);
      } catch {
        // Invalid/expired token ignored here; requirePayzoAuth enforces it
      }
    }
  }
  next();
}

export function requirePayzoAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.payzoUser?.userId) {
    res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Please sign in to your Payzo account.' },
    });
    return;
  }
  next();
}
