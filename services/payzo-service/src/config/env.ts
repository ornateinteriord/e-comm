import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), '.env'), override: false });
dotenv.config({ path: path.resolve(process.cwd(), '../../.env'), override: false });

export type A1TopupEnvMode = 'sandbox' | 'live';

export interface PayzoConfig {
  port: number;
  nodeEnv: string;
  isVercel: boolean;
  mongoUri: string;
  payzoDbName: string;
  authDbName: string;
  jwtSecret: string;
  jwtRefreshSecret: string;
  jwtAccessExpiry: string;
  jwtRefreshExpiry: string;
  bcryptRounds: number;
  allowedOrigins: string[];
  a1Topup: {
    env: A1TopupEnvMode;
    apiToken: string;
    baseUrl: string;
    disputePath: string;
    timeoutMs: number;
    isConfigured: boolean;
  };
  a1Plan: {
    username: string;
    password: string;
    baseUrl: string;
    useRemoteSandbox: boolean;
    timeoutMs: number;
    isConfigured: boolean;
  };
  razorpay: {
    keyId: string;
    keySecret: string;
    webhookSecret: string;
    isConfigured: boolean;
  };
}

function resolveA1TopupBaseUrl(envMode: A1TopupEnvMode, override?: string): string {
  const clean = (override ?? '').trim().replace(/\/+$/, '');
  if (clean) return clean;
  return envMode === 'live'
    ? 'https://business.a1topup.com/recharge'
    : 'https://business.a1topup.com/sandbox';
}

function resolveA1PlanBaseUrl(useRemoteSandbox: boolean, override?: string): string {
  const clean = (override ?? '').trim().replace(/\/+$/, '');
  if (clean) return clean;
  return useRemoteSandbox
    ? 'https://a1planapi.com/sandbox_api'
    : 'https://a1planapi.com/planapi';
}

export function getPayzoConfig(): PayzoConfig {
  const a1EnvRaw = (process.env.A1TOPUP_ENV ?? 'sandbox').toLowerCase().trim();
  const a1Env: A1TopupEnvMode = a1EnvRaw === 'live' || a1EnvRaw === 'production' ? 'live' : 'sandbox';
  const a1Token = (process.env.A1TOPUP_API_TOKEN ?? '').trim();

  const a1PlanUsername = (process.env.A1PLAN_USERNAME ?? '').trim();
  const a1PlanPassword = (process.env.A1PLAN_PASSWORD ?? '').trim();
  const useRemoteSandbox = (process.env.A1PLAN_USE_REMOTE_SANDBOX ?? 'false').toLowerCase() === 'true';

  const rzpKeyId = (process.env.RAZORPAY_KEY_ID ?? '').trim();
  const rzpKeySecret = (process.env.RAZORPAY_KEY_SECRET ?? '').trim();
  const rzpWebhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET ?? '').trim();

  const staticAllowed = [
    'http://localhost:5190',
    'http://127.0.0.1:5190',
    'http://localhost:5173',
    'http://localhost:4000',
  ];
  const envAllowed = (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return {
    port: Number(process.env.PAYZO_SERVICE_PORT ?? process.env.PORT ?? 4013),
    nodeEnv: process.env.NODE_ENV ?? 'development',
    isVercel: process.env.VERCEL === '1',
    mongoUri: (process.env.MONGODB_URI || process.env.MONGODB_URI_PROD || '').trim(),
    payzoDbName: (process.env.PAYZO_DB_NAME ?? 'ornate_payzo').trim(),
    authDbName: (process.env.AUTH_DB_NAME ?? 'ornate_auth').trim(),
    jwtSecret: (
      process.env.PAYZO_JWT_SECRET ??
      process.env.JWT_ACCESS_SECRET ??
      'payzo_jwt_access_secret_key_change_in_production_2026'
    ).trim(),
    jwtRefreshSecret: (
      process.env.PAYZO_JWT_REFRESH_SECRET ??
      process.env.JWT_REFRESH_SECRET ??
      'payzo_jwt_refresh_secret_key_change_in_production_2026'
    ).trim(),
    jwtAccessExpiry: (process.env.JWT_ACCESS_EXPIRY ?? '7d').trim(),
    jwtRefreshExpiry: (process.env.JWT_REFRESH_EXPIRY ?? '30d').trim(),
    bcryptRounds: Number(process.env.BCRYPT_ROUNDS ?? 10),
    allowedOrigins: [...new Set([...staticAllowed, ...envAllowed])],
    a1Topup: {
      env: a1Env,
      apiToken: a1Token,
      baseUrl: resolveA1TopupBaseUrl(a1Env, process.env.A1TOPUP_BASE_URL),
      disputePath: (process.env.A1TOPUP_DISPUTE_PATH ?? 'dispute').replace(/^\/+/, ''),
      timeoutMs: Number(process.env.A1TOPUP_TIMEOUT_MS ?? 35000),
      isConfigured: Boolean(a1Token),
    },
    a1Plan: {
      username: a1PlanUsername || (useRemoteSandbox ? 'sandbox' : ''),
      password: a1PlanPassword || (useRemoteSandbox ? 'sandbox123' : ''),
      baseUrl: resolveA1PlanBaseUrl(useRemoteSandbox && !a1PlanUsername, process.env.A1PLAN_BASE_URL),
      useRemoteSandbox,
      timeoutMs: Number(process.env.A1PLAN_TIMEOUT_MS ?? 15000),
      isConfigured: Boolean(a1PlanUsername && a1PlanPassword),
    },
    razorpay: {
      keyId: rzpKeyId,
      keySecret: rzpKeySecret,
      webhookSecret: rzpWebhookSecret,
      isConfigured: Boolean(rzpKeyId && rzpKeySecret),
    },
  };
}
