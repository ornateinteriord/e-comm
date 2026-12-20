// Trigger deployment - product-service (consolidated with inventory & search)
import 'dotenv/config';
import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { connectDB, mongoose } from '@ornate/db';
import { createLogger } from '@ornate/logger';
import productRoutes from './routes/product.routes.js';
import inventoryRoutes from './routes/inventory.routes.js';
import searchRoutes from './routes/search.routes.js';
import mobilityCatalogRoutes from './routes/mobility-catalog.routes.js';
import {
  checkStock,
  reserveStock,
  deductStock,
  adminListInventory,
  adminAdjustStock,
  adminListMovements,
} from './controllers/inventory.controller.js';
import { attachUser, requireAuth, requireRole } from './middleware/auth.middleware.js';

const log = createLogger('product-service');
const app: Express = express();
const PORT = process.env.PRODUCT_SERVICE_PORT ?? 4003;

app.use(helmet());
const staticAllowed = [
  'http://localhost:4000',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
  'http://localhost:3000',
  'https://e-shopy-admin.vercel.app',
  'https://e-shopy-ui.vercel.app',
  'https://e-shophy-admin.vercel.app',
  'https://e-shophy-ui.vercel.app',
  'https://e-comm-three-eta.vercel.app',
  'https://e-comm-admin-gules.vercel.app',
  'https://admin.eshopy.biz',
  'https://seller.eshopy.biz',
  'https://store.eshopy.biz',
  'https://vendor.eshopy.biz',
  'https://www.eshopy.biz',
  'https://eshopy.biz',
  'https://www.vaygo.biz',
  'https://vaygo.biz',
  'https://www.odootaxi.com',
  'https://odootaxi.com',
];
const envAllowed = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const ESHOPY_SUBDOMAIN_REGEX = /^https?:\/\/(?:[a-zA-Z0-9-]+\.)*(?:eshopy\.biz|vaygo\.biz|odootaxi\.com)(?::\d+)?$/i;
const VERCEL_SUBDOMAIN_REGEX = /^https?:\/\/(?:[a-zA-Z0-9-]+\.)*vercel\.app(?::\d+)?$/i;
const LOCALHOST_REGEX = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i;

const isOriginAllowed = (origin?: string): boolean => {
  if (!origin) return true;
  const cleanOrigin = origin.trim().replace(/\/+$/, '');
  if (staticAllowed.includes(cleanOrigin) || envAllowed.includes(cleanOrigin)) return true;
  if (ESHOPY_SUBDOMAIN_REGEX.test(cleanOrigin)) return true;
  if (VERCEL_SUBDOMAIN_REGEX.test(cleanOrigin)) return true;
  if (LOCALHOST_REGEX.test(cleanOrigin)) return true;
  try {
    const { hostname } = new URL(cleanOrigin);
    if (
      hostname.endsWith('.eshopy.biz') ||
      hostname === 'eshopy.biz' ||
      hostname.endsWith('.vaygo.biz') ||
      hostname === 'vaygo.biz' ||
      hostname.endsWith('.odootaxi.com') ||
      hostname === 'odootaxi.com'
    )
      return true;
    if (hostname.endsWith('.vercel.app')) return true;
    if (hostname === 'localhost' || hostname === '127.0.0.1') return true;
  } catch {}
  return false;
};

app.use((req: Request, res: Response, next) => {
  const origin = req.headers.origin;
  if (origin && isOriginAllowed(origin)) {
    const cleanOrigin = origin.trim().replace(/\/+$/, '');
    res.setHeader('Access-Control-Allow-Origin', cleanOrigin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD');
    res.setHeader(
      'Access-Control-Allow-Headers',
      req.headers['access-control-request-headers'] ||
        'Content-Type, Authorization, X-Requested-With, Accept, Origin, Cookie, X-CSRF-Token, x-session-id, X-Client-Type, x-client-type, Cache-Control, Pragma, Expires, x-seller-id, X-Seller-Id, x-store-id, X-Store-Id',
    );
    res.setHeader('Access-Control-Expose-Headers', 'Set-Cookie');
    res.setHeader('Access-Control-Max-Age', '86400');
  }

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  next();
});

const productCors = cors({
  origin: (requestOrigin, callback) => {
    if (!requestOrigin) return callback(null, true);
    const cleanOrigin = requestOrigin.trim().replace(/\/+$/, '');
    if (isOriginAllowed(cleanOrigin)) return callback(null, cleanOrigin);
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'Accept',
    'Origin',
    'Cookie',
    'X-CSRF-Token',
    'x-session-id',
    'X-Client-Type',
    'x-client-type',
    'Cache-Control',
    'Pragma',
    'Expires',
    'x-seller-id',
    'X-Seller-Id',
    'x-store-id',
    'X-Store-Id',
  ],
  exposedHeaders: ['Set-Cookie'],
  optionsSuccessStatus: 200,
});

app.use(productCors);
app.options('*', productCors);
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

const limiter = rateLimit({ windowMs: 60_000, max: 300, standardHeaders: true, legacyHeaders: false });
app.use(limiter);

app.get('/', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    message: 'Product & Catalog service running successfully',
    service: 'product-service',
    timestamp: new Date().toISOString(),
  });
});

app.get('/health', (_req: Request, res: Response) => res.json({ status: 'ok', service: 'product-service' }));

// Ensure MongoDB connection is active before processing data routes
app.use(async (req: Request, _res: Response, next: NextFunction) => {
  if (req.path === '/health' || req.path === '/') return next();
  try {
    if (mongoose.connection.readyState !== 1) {
      await connectDB(
        process.env.MONGODB_URI || process.env.MONGODB_URI_PROD || '',
        process.env.PRODUCT_DB_NAME ?? 'ornate_products',
        { exitOnError: false, maxRetries: 3, serverSelectionTimeoutMS: 5000, connectTimeoutMS: 5000 },
      );
    }
    next();
  } catch (err: any) {
    log.error({ err: err?.message, path: req.url }, 'Failed to establish MongoDB connection for request');
    next(err);
  }
});

// Core product & category routes
app.use(productRoutes);

// ODOO TAXI & Vaygo Carrier locations and vehicle catalog
app.use(mobilityCatalogRoutes);

// Search routes
app.use('/api/v1/search', searchRoutes);
app.use('/search', searchRoutes);

// Inventory routes
app.use('/api/v1/inventory', inventoryRoutes);
app.use('/inventory', inventoryRoutes);

// Direct mapping for gateway forwarded subpaths
app.use(attachUser);
app.post('/api/v1/inventory/check', checkStock);
app.post('/api/v1/inventory/reserve', reserveStock);
app.post('/api/v1/inventory/deduct', deductStock);

app.get('/api/v1/admin/inventory', requireAuth, requireRole('inventory_manager', 'admin', 'super_admin'), adminListInventory);
app.post('/api/v1/admin/inventory/adjust', requireAuth, requireRole('inventory_manager', 'admin', 'super_admin'), adminAdjustStock);
app.get('/api/v1/admin/inventory/movements', requireAuth, requireRole('inventory_manager', 'admin', 'super_admin'), adminListMovements);

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
  log.error({ err, path: req.url }, 'Unhandled error');
  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: process.env.NODE_ENV === 'production' ? 'An unexpected error occurred.' : err.message,
    },
  });
});

async function start(): Promise<void> {
  try {
    await connectDB(
      process.env.MONGODB_URI || process.env.MONGODB_URI_PROD || '',
      process.env.PRODUCT_DB_NAME ?? 'ornate_products',
      { exitOnError: false, maxRetries: 3, serverSelectionTimeoutMS: 5000, connectTimeoutMS: 5000 },
    );
  } catch (err) {
    log.error({ err }, 'MongoDB connection warning - will retry on demand');
  }

  if (process.env.VERCEL !== '1') {
    app.listen(PORT, () => log.info({ port: PORT }, 'Product service listening'));
  }
}

start();
export default app;
