import dotenv from 'dotenv';
import path from 'node:path';
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

import { connectDB, disconnectDB } from '@ornate/db';
import {
  AppRelease,
  DEFAULT_DELIVERY_APK_URL,
  DEFAULT_DELIVERY_RELEASE_NOTES,
} from '../models/app-release.model.js';

async function main(): Promise<void> {
  await connectDB(
    process.env.MONGODB_URI ?? 'mongodb://localhost:27017',
    process.env.AUTH_DB_NAME ?? 'ornate_auth',
  );

  const doc = await AppRelease.findOneAndUpdate(
    { key: 'delivery_android' },
    {
      $set: {
        key: 'delivery_android',
        versionName: '1.0.9',
        versionCode: 109,
        minSupportedVersionCode: 100,
        apkUrl: DEFAULT_DELIVERY_APK_URL,
        releaseNotes: DEFAULT_DELIVERY_RELEASE_NOTES,
        webVersion: '',
        webBuild: 0,
        webBundleUrl: '',
        minNativeVersionCode: 109,
        updatedBy: 'seed-rider-apk',
      },
    },
    { upsert: true, new: true },
  ).lean();

  console.log('Stored Rider APK release in DB:', {
    key: doc?.key,
    apkUrl: doc?.apkUrl,
    versionName: doc?.versionName,
    versionCode: doc?.versionCode,
  });

  await disconnectDB();
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Failed to seed Rider APK link:', err);
    process.exit(1);
  });
