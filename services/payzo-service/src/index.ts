import 'dotenv/config';
import express, { Express, NextFunction, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import { connectDB, mongoose } from '@ornate/db';
import { createLogger } from '@ornate/logger';
import { getPayzoConfig } from './config/env.js';
import { getProviderConfigSummary } from './providers/provider.factory.js';
import payzoRoutes from './routes/payzo.routes.js';
import { reconcileStuckPendingOrders } from './services/recharge.service.js';

const log = createLogger('payzo-service');
const cfg = getPayzoConfig();
const app: Express = express();

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  }),
);

const VERCEL_REGEX = /^https?:\/\/(?:[a-zA-Z0-9-]+\.)*vercel\.app(?::\d+)?$/i;
const CLOUDFLARE_REGEX = /^https?:\/\/(?:[a-zA-Z0-9-]+\.)*workers\.dev(?::\d+)?$/i;
const PAGES_REGEX = /^https?:\/\/(?:[a-zA-Z0-9-]+\.)*pages\.dev(?::\d+)?$/i;
const BRAND_DOMAIN_REGEX = /^https?:\/\/(?:[a-zA-Z0-9-]+\.)*(?:eshopy\.biz|vaygo\.biz|odootaxi\.com|payzo\.in|payzo\.biz)(?::\d+)?$/i;
const LOCALHOST_REGEX = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i;

function isOriginAllowed(origin?: string): boolean {
  if (!origin) return true;
  const clean = origin.trim().replace(/\/+$/, '');
  if (cfg.allowedOrigins.includes(clean)) return true;
  return (
    LOCALHOST_REGEX.test(clean) ||
    VERCEL_REGEX.test(clean) ||
    CLOUDFLARE_REGEX.test(clean) ||
    PAGES_REGEX.test(clean) ||
    BRAND_DOMAIN_REGEX.test(clean)
  );
}

app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  if (origin && isOriginAllowed(origin)) {
    const clean = origin.trim().replace(/\/+$/, '');
    res.setHeader('Access-Control-Allow-Origin', clean);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD');
    res.setHeader(
      'Access-Control-Allow-Headers',
      req.headers['access-control-request-headers'] ||
        'Content-Type, Authorization, X-Requested-With, Accept, Origin, Cookie',
    );
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }
  next();
});

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const clean = origin.trim().replace(/\/+$/, '');
      if (isOriginAllowed(clean)) return callback(null, clean);
      return callback(null, false);
    },
    credentials: true,
    optionsSuccessStatus: 200,
  }),
);

app.use(cookieParser());
app.use(
  express.json({
    limit: '2mb',
    verify: (req: Request & { rawBody?: Buffer }, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);
app.use(express.urlencoded({ extended: true }));

app.use(
  rateLimit({
    windowMs: 60_000,
    max: Number(process.env.RATE_LIMIT_MAX ?? 300),
    standardHeaders: true,
    legacyHeaders: false,
  }),
);

app.get('/', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'payzo-service',
    provider: getProviderConfigSummary(),
    timestamp: new Date().toISOString(),
  });
});

app.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'payzo-service',
    dbReady: mongoose.connection.readyState === 1,
    provider: getProviderConfigSummary(),
    timestamp: new Date().toISOString(),
  });
});

// Ensure MongoDB connection on demand (critical for Vercel serverless cold starts)
app.use(async (req: Request, res: Response, next: NextFunction) => {
  if (
    req.path === '/' ||
    req.path === '/health' ||
    req.path.startsWith('/api/payzo/catalog') ||
    req.path.startsWith('/api/payzo/provider/status') ||
    req.path.startsWith('/api/payzo/lookup') ||
    req.path === '/api/payzo/bills/fetch'
  ) {
    return next();
  }
  if (!cfg.mongoUri) {
    return next();
  }
  try {
    if (mongoose.connection.readyState !== 1) {
      await connectDB(cfg.mongoUri, cfg.payzoDbName, {
        exitOnError: false,
        maxRetries: 3,
        serverSelectionTimeoutMS: 5000,
        connectTimeoutMS: 5000,
      });
    }
    return next();
  } catch (err) {
    log.error({ err }, 'MongoDB connection failed for Payzo request');
    res.status(503).json({
      success: false,
      error: { code: 'DB_UNAVAILABLE', message: 'Database temporarily unavailable.' },
    });
  }
});

app.use('/api/payzo', payzoRoutes);

app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
  log.error({ err: err.message, path: req.url }, 'Unhandled payzo-service error');
  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: cfg.nodeEnv === 'production' ? 'An unexpected error occurred.' : err.message,
    },
  });
});

async function start(): Promise<void> {
  if (!cfg.isVercel) {
    app.listen(cfg.port, () => {
      log.info({ port: cfg.port, provider: getProviderConfigSummary() }, 'Payzo service listening');
    });

    // Background pending order reconciliation every 60s on non-serverless hosts
    setInterval(() => {
      if (mongoose.connection.readyState === 1) {
        void reconcileStuckPendingOrders().catch((err) =>
          log.warn({ err }, 'Pending order reconciliation loop error'),
        );
      }
    }, 60_000);
  }

  if (cfg.mongoUri) {
    connectDB(cfg.mongoUri, cfg.payzoDbName, {
      exitOnError: false,
      maxRetries: 2,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
    }).catch((err) => {
      log.warn({ err }, 'Initial MongoDB connection warning - will retry on demand');
    });
  } else {
    log.warn('MONGODB_URI is not configured; database operations will require MONGODB_URI.');
  }
}

void start();

export default app;
