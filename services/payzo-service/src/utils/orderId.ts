import crypto from 'node:crypto';

export function generatePayzoOrderId(prefix = 'PZO'): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}${ts}${rand}`;
}

export function normalizeMobile(raw: unknown): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}
