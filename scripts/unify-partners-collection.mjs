#!/usr/bin/env node
/**
 * Idempotently migrates all documents from `ornate_auth.taxi_partners` into
 * the unified `ornate_auth.delivery_partners` collection (`partnerProgram: 'taxi'`)
 * across both Dev (`MONGODB_URI`) and Prod (`MONGODB_URI_PROD`), then drops
 * the legacy `taxi_partners` collection after verifying every document is present.
 *
 * Usage:
 *   node scripts/unify-partners-collection.mjs         # Runs DEV + PROD
 *   node scripts/unify-partners-collection.mjs --dev   # Runs DEV only
 *   node scripts/unify-partners-collection.mjs --prod  # Runs PROD only
 */

import dotenv from 'dotenv';
import mongoose from 'mongoose';

dotenv.config({ path: '.env' });
dotenv.config({ path: 'services/auth-service/.env' });

const AUTH_DB_NAME = process.env.AUTH_DB_NAME || 'ornate_auth';

async function migrateTarget(label, uri) {
  if (!uri) {
    console.warn(`[${label}] Skipped — MongoDB URI not configured.`);
    return;
  }

  const conn = await mongoose
    .createConnection(uri, {
      dbName: AUTH_DB_NAME,
      serverSelectionTimeoutMS: 12000,
    })
    .asPromise();

  try {
    const collections = await conn.db.listCollections().toArray();
    const hasTaxiCol = collections.some((c) => c.name === 'taxi_partners');
    const unifiedCol = conn.db.collection('delivery_partners');

    if (!hasTaxiCol) {
      const counts = await unifiedCol
        .aggregate([{ $group: { _id: '$partnerProgram', count: { $sum: 1 } } }])
        .toArray();
      console.log(`[${label}] No legacy taxi_partners collection. Unified delivery_partners counts:`, counts);
      return;
    }

    const legacyCol = conn.db.collection('taxi_partners');
    const docs = await legacyCol.find({}).toArray();
    console.log(`[${label}] Found ${docs.length} document(s) in taxi_partners.`);

    let migrated = 0;
    for (const doc of docs) {
      const { _id, ...rest } = doc;
      const partnerId = String(doc.partnerId || '');
      const unifiedDoc = {
        ...rest,
        partnerProgram: 'taxi',
        role: doc.role || 'taxi_partner',
        servicePincodes: Array.isArray(doc.servicePincodes)
          ? doc.servicePincodes
          : Array.isArray(doc.serviceAreas)
            ? doc.serviceAreas
            : doc.pincode
              ? [String(doc.pincode)]
              : [],
        serviceAreas: Array.isArray(doc.serviceAreas) ? doc.serviceAreas : [],
        totalDeliveries: typeof doc.totalDeliveries === 'number' ? doc.totalDeliveries : 0,
        totalTrips: typeof doc.totalTrips === 'number' ? doc.totalTrips : 0,
        totalEarningsPaise: typeof doc.totalEarningsPaise === 'number' ? doc.totalEarningsPaise : 0,
        cashInHandPaise: typeof doc.cashInHandPaise === 'number' ? doc.cashInHandPaise : 0,
        updatedAt: new Date(),
      };

      const existing = await unifiedCol.findOne({
        $or: [{ _id }, ...(partnerId ? [{ partnerId }] : []), ...(doc.mobileNumber ? [{ mobileNumber: doc.mobileNumber }] : [])],
      });

      if (existing) {
        await unifiedCol.updateOne(
          { _id: existing._id },
          {
            $set: {
              ...unifiedDoc,
              partnerId: existing.partnerId || partnerId,
            },
          },
        );
      } else {
        await unifiedCol.insertOne({
          _id,
          ...unifiedDoc,
          createdAt: doc.createdAt || new Date(),
        });
      }
      migrated += 1;
    }

    // Backfill null/missing partnerProgram on legacy rider rows only if unset? Keep Rider null compatibility intact,
    // verify all migrated TXI docs exist before dropping taxi_partners.
    for (const doc of docs) {
      const check = await unifiedCol.findOne({ partnerId: doc.partnerId, partnerProgram: 'taxi' });
      if (!check) {
        throw new Error(`[${label}] Verification failed: missing partnerId=${doc.partnerId} after upsert!`);
      }
    }

    await legacyCol.drop();
    const counts = await unifiedCol
      .aggregate([{ $group: { _id: '$partnerProgram', count: { $sum: 1 } } }])
      .toArray();
    console.log(`[${label}] Migrated ${migrated} partner(s) and dropped legacy taxi_partners. Unified counts:`, counts);
  } finally {
    await conn.close();
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const runDev = args.size === 0 || args.has('--dev');
  const runProd = args.size === 0 || args.has('--prod');

  if (runDev) await migrateTarget('DEV', process.env.MONGODB_URI);
  if (runProd) await migrateTarget('PROD', process.env.MONGODB_URI_PROD);
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
