import mongoose from 'mongoose';
import { createLogger } from '@ornate/logger';

const log = createLogger('db');

let isConnected = false;
let listenersAttached = false;
let connectionPromise: Promise<void> | null = null;

export interface ConnectDBOptions {
  maxRetries?: number;
  serverSelectionTimeoutMS?: number;
  connectTimeoutMS?: number;
  socketTimeoutMS?: number;
  maxPoolSize?: number;
  minPoolSize?: number;
  exitOnError?: boolean;
}

function isNetworkOrWhitelistError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('whitelist') ||
    msg.includes('ReplicaSetNoPrimary') ||
    msg.includes('serverSelectionTimeoutMS') ||
    msg.includes('querySrv') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('ENOTFOUND') ||
    msg.includes('ECONNREFUSED')
  );
}

function printAtlasDiagnosticBox(dbName: string, uri: string, err: unknown): void {
  const msg = err instanceof Error ? err.message : String(err);
  // Mask password in URI for logging
  const maskedUri = uri.replace(/\/\/[^:]+:([^@]+)@/, '//***:***@');

  console.error('\n' + '='.repeat(78));
  console.error('[MongoDB] ALL CONNECTION ATTEMPTS FAILED');
  console.error(`Target Database : ${dbName}`);
  console.error(`Cluster URI     : ${maskedUri}`);
  console.error(`Root Cause      : ${msg}`);
  console.error('-'.repeat(78));
  console.error('PROBABLE CAUSE: MongoDB Atlas IP Access List (Whitelist) or Network Timeout');
  console.error('Atlas blocks connections from any IP that is not explicitly whitelisted.');
  console.error('\nHOW TO RESOLVE IN MONGODB ATLAS:');
  console.error('  1. Open MongoDB Atlas: https://cloud.mongodb.com');
  console.error('  2. In the left navigation sidebar under "Security", click "Network Access"');
  console.error('  3. Click the "+ ADD IP ADDRESS" button');
  console.error('  4. For seamless development, click "ALLOW ACCESS FROM ANYWHERE" (0.0.0.0/0)');
  console.error('     (Or click "ADD CURRENT IP ADDRESS" to whitelist your current network only)');
  console.error('  5. Click "Confirm" and wait 1-2 minutes for Atlas to propagate the changes.');
  console.error('\nALTERNATIVE (LOCAL MONGODB):');
  console.error('  Set MONGODB_URI=mongodb://localhost:27017 in your .env file to run locally.');
  console.error('='.repeat(78) + '\n');
}

function setupListeners(): void {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('disconnected', () => {
    isConnected = false;
    log.warn('MongoDB disconnected');
  });

  mongoose.connection.on('connected', () => {
    isConnected = true;
    log.info('MongoDB connected');
  });

  mongoose.connection.on('reconnected', () => {
    isConnected = true;
    log.info('MongoDB reconnected');
  });

  mongoose.connection.on('error', (err: unknown) => {
    log.error({ err }, 'MongoDB runtime error');
  });
}

function prepareUri(rawUri: string): string {
  let uri = rawUri.trim();
  // Ensure mongodb+srv URIs have retryWrites & w=majority if no query params present
  if (uri.startsWith('mongodb+srv://') && !uri.includes('?')) {
    uri = `${uri.replace(/\/$/, '')}/?retryWrites=true&w=majority`;
  }
  return uri;
}

export async function connectDB(
  rawUri: string,
  dbName: string,
  options?: ConnectDBOptions,
): Promise<void> {
  // If already connected and ready, return immediately
  if (mongoose.connection.readyState === 1) {
    isConnected = true;
    return;
  }

  // If a connection attempt is already in flight, share that promise
  if (connectionPromise) {
    return connectionPromise;
  }

  connectionPromise = (async () => {
    const isVercel = process.env.VERCEL === '1';
    const effectiveUri =
      (rawUri && rawUri.trim()) ||
      process.env.MONGODB_URI ||
      process.env.MONGODB_URI_PROD ||
      '';

    if (!effectiveUri) {
      log.error({ dbName }, 'MongoDB connection URI is missing in environment variables');
      return;
    }

    const uri = prepareUri(effectiveUri);
    const maxRetries = options?.maxRetries ?? (isVercel ? 2 : Number(process.env.MONGODB_MAX_RETRIES ?? 3));
    const serverSelectionTimeoutMS =
      options?.serverSelectionTimeoutMS ??
      (isVercel ? 5000 : Number(process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS ?? 15000));
    const connectTimeoutMS =
      options?.connectTimeoutMS ?? (isVercel ? 5000 : Number(process.env.MONGODB_CONNECT_TIMEOUT_MS ?? 15000));
    const socketTimeoutMS =
      options?.socketTimeoutMS ?? Number(process.env.MONGODB_SOCKET_TIMEOUT_MS ?? 20000);
    const maxPoolSize = options?.maxPoolSize ?? Number(process.env.MONGODB_MAX_POOL_SIZE ?? 10);
    const minPoolSize = options?.minPoolSize ?? Number(process.env.MONGODB_MIN_POOL_SIZE ?? 1);
    const exitOnError = options?.exitOnError ?? (process.env.NODE_ENV !== 'test' && !isVercel);

    let lastError: unknown = null;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        if (attempt > 1) {
          log.info({ dbName, attempt, maxRetries }, 'Retrying MongoDB connection...');
        }

        await mongoose.connect(uri, {
          dbName,
          maxPoolSize,
          minPoolSize,
          maxIdleTimeMS: 60000,
          autoIndex: process.env.DISABLE_AUTO_INDEX !== 'true',
          serverSelectionTimeoutMS,
          connectTimeoutMS,
          socketTimeoutMS,
          retryWrites: true,
          w: 'majority',
        });

        isConnected = true;
        log.info({ dbName, attempt }, 'MongoDB connected successfully');
        setupListeners();
        if (
          dbName === (process.env.AUTH_DB_NAME ?? 'ornate_auth') ||
          dbName === (process.env.ORDER_DB_NAME ?? 'ornate_orders')
        ) {
          void ensureEcashIndexes();
        }
        return;
      } catch (err: unknown) {
        lastError = err;
        const isLastAttempt = attempt >= maxRetries;
        const isWhitelistOrNet = isNetworkOrWhitelistError(err);

        if (!isLastAttempt) {
          const delayMs = Math.min(2000 * Math.pow(1.5, attempt - 1), 10000);
          log.warn(
            {
              dbName,
              attempt,
              maxRetries,
              nextRetryInMs: delayMs,
              isWhitelistOrNet,
              err: err instanceof Error ? err.message : String(err),
            },
            `MongoDB connection attempt ${attempt}/${maxRetries} failed. Retrying in ${delayMs}ms...`,
          );
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
    }

    // Optional fallback connection to MONGODB_FALLBACK_URI or MONGODB_URI_PROD
    const fallbackUri = process.env.MONGODB_FALLBACK_URI || process.env.MONGODB_URI_PROD;
    if (fallbackUri && prepareUri(fallbackUri) !== uri) {
      try {
        log.warn({ dbName }, 'Primary MongoDB connection failed. Trying fallback URI...');
        await mongoose.connect(prepareUri(fallbackUri), {
          dbName,
          maxPoolSize,
          minPoolSize,
          maxIdleTimeMS: 60000,
          autoIndex: process.env.DISABLE_AUTO_INDEX !== 'true',
          serverSelectionTimeoutMS: 5000,
          connectTimeoutMS: 5000,
          socketTimeoutMS,
          retryWrites: true,
          w: 'majority',
        });
        isConnected = true;
        log.info({ dbName }, 'MongoDB connected successfully via fallback URI');
        setupListeners();
        if (
          dbName === (process.env.AUTH_DB_NAME ?? 'ornate_auth') ||
          dbName === (process.env.ORDER_DB_NAME ?? 'ornate_orders')
        ) {
          void ensureEcashIndexes();
        }
        return;
      } catch (fallbackErr) {
        log.error({ fallbackErr }, 'Fallback MongoDB connection also failed');
      }
    }

    // All attempts exhausted
    printAtlasDiagnosticBox(dbName, uri, lastError);
    log.error({ err: lastError, dbName, maxRetries }, 'MongoDB connection failed after all retries');

    if (exitOnError) {
      process.exit(1);
    } else {
      throw lastError;
    }
  })();

  try {
    await connectionPromise;
  } finally {
    connectionPromise = null;
  }
}

export async function ensureDbConnected(
  dbName: string = process.env.PRODUCT_DB_NAME ?? 'ornate_products',
  uri?: string,
): Promise<void> {
  if (mongoose.connection.readyState === 1) return;
  const targetUri = uri || process.env.MONGODB_URI || process.env.MONGODB_URI_PROD || '';
  await connectDB(targetUri, dbName, {
    exitOnError: false,
    maxRetries: 2,
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 5000,
  });
}

let ecashIndexesEnsured = false;

type EcashIndexSpec = {
  key: Record<string, 1 | -1>;
  options?: mongoose.mongo.CreateIndexesOptions;
};

function indexKeySignature(key: Record<string, unknown>): string {
  return JSON.stringify(Object.entries(key));
}

function isIndexConflictError(err: unknown): boolean {
  const code = (err as { code?: number })?.code;
  const codeName = (err as { codeName?: string })?.codeName;
  return (
    code === 85 ||
    code === 86 ||
    codeName === 'IndexOptionsConflict' ||
    codeName === 'IndexKeySpecsConflict'
  );
}

async function ensureCollectionIndexes(
  col: mongoose.mongo.Collection,
  specs: EcashIndexSpec[],
): Promise<void> {
  let existingKeySignatures = new Set<string>();
  try {
    const existing = await col.listIndexes().toArray();
    existingKeySignatures = new Set(
      existing
        .filter((idx) => idx?.key && typeof idx.key === 'object')
        .map((idx) => indexKeySignature(idx.key as Record<string, unknown>)),
    );
  } catch {
    // Collection may not exist yet; createIndex will create it if needed.
  }

  for (const { key, options } of specs) {
    if (existingKeySignatures.has(indexKeySignature(key))) {
      continue;
    }
    try {
      await col.createIndex(key, options);
    } catch (err) {
      // Preserve pre-existing legacy indexes (e.g. unique Member_id_1 without sparse) without failing.
      if (isIndexConflictError(err)) {
        continue;
      }
      throw err;
    }
  }
}

/**
 * Idempotently ensures indexes on cross-DB `e-cash` collections (`commission_tbl`, `vendor_tbl`)
 * that do not have local Mongoose schemas in the microservices.
 */
export async function ensureEcashIndexes(ecashDbName = process.env.ECASH_DB_NAME ?? 'e-cash'): Promise<void> {
  if (ecashIndexesEnsured || process.env.DISABLE_AUTO_INDEX === 'true') return;
  if (mongoose.connection.readyState !== 1) return;
  ecashIndexesEnsured = true;

  try {
    const conn = mongoose.connection as unknown as {
      getClient?: () => { db: (name: string) => mongoose.mongo.Db };
      client?: { db: (name: string) => mongoose.mongo.Db };
    };
    const client = typeof conn.getClient === 'function' ? conn.getClient() : conn.client;
    if (!client) return;

    const ecashDb = client.db(ecashDbName);
    const commCol = ecashDb.collection('commission_tbl');
    const vendorCol = ecashDb.collection('vendor_tbl');

    await Promise.all([
      ensureCollectionIndexes(commCol, [
        { key: { transaction_id: 1, account_type_id: 1 }, options: { background: true } },
        { key: { account_type_id: 1 }, options: { background: true } },
        { key: { userId: 1, status: 1 }, options: { background: true } },
        { key: { beneficiary_id: 1, status: 1 }, options: { background: true } },
      ]),
      ensureCollectionIndexes(vendorCol, [
        { key: { Member_id: 1 }, options: { sparse: true, background: true } },
        { key: { member_id: 1 }, options: { sparse: true, background: true } },
        { key: { member_code: 1 }, options: { sparse: true, background: true } },
        { key: { Member_Code: 1 }, options: { sparse: true, background: true } },
        { key: { mobileno: 1 }, options: { sparse: true, background: true } },
        { key: { email: 1 }, options: { sparse: true, background: true } },
        { key: { introducer: 1 }, options: { sparse: true, background: true } },
        { key: { sponsor_id: 1 }, options: { sparse: true, background: true } },
      ]),
    ]);
    log.info({ ecashDbName }, 'Ensured e-cash cross-DB indexes');
  } catch (err) {
    ecashIndexesEnsured = false;
    log.warn({ err, ecashDbName }, 'Non-fatal: failed to ensure e-cash indexes');
  }
}

export async function disconnectDB(): Promise<void> {
  if (!isConnected) return;
  await mongoose.disconnect();
  isConnected = false;
  log.info('MongoDB disconnected cleanly');
}

export { mongoose };
export * from 'mongoose';
