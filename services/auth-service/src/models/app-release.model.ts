import mongoose, { Schema, Document } from 'mongoose';
import type { DeliveryAppReleaseInfo } from '@ornate/types';

export interface IAppRelease extends Document {
  key: string;
  versionName: string;
  versionCode: number;
  minSupportedVersionCode: number;
  apkUrl: string;
  playStoreUrl?: string;
  releaseNotes?: string;
  forceUpdate: boolean;
  updatedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

export const DEFAULT_DELIVERY_APK_URL =
  'https://github.com/ornateinteriord/e-comm/releases/download/1.0.2/EShopyRider-1.0.2.apk';

const appReleaseSchema = new Schema<IAppRelease>(
  {
    key: { type: String, required: true, unique: true, default: 'delivery_android' },
    versionName: { type: String, required: true, default: '1.0.2' },
    versionCode: { type: Number, required: true, default: 102 },
    minSupportedVersionCode: { type: Number, required: true, default: 100 },
    apkUrl: { type: String, default: DEFAULT_DELIVERY_APK_URL, trim: true },
    playStoreUrl: { type: String, default: '', trim: true },
    releaseNotes: { type: String, default: '' },
    forceUpdate: { type: Boolean, default: false },
    updatedBy: { type: String },
  },
  { timestamps: true, collection: 'app_releases' },
);

export const AppRelease = mongoose.model<IAppRelease>('AppRelease', appReleaseSchema, 'app_releases');

export async function ensureDefaultDeliveryAppRelease(): Promise<void> {
  await AppRelease.findOneAndUpdate(
    { key: 'delivery_android' },
    {
      $setOnInsert: {
        key: 'delivery_android',
        versionName: '1.0.2',
        versionCode: 102,
        minSupportedVersionCode: 100,
        apkUrl: DEFAULT_DELIVERY_APK_URL,
        playStoreUrl: '',
        releaseNotes: '',
        forceUpdate: false,
      },
    },
    { upsert: true, new: true },
  ).lean();
}

export async function getDeliveryAppReleaseInfo(): Promise<DeliveryAppReleaseInfo> {
  let doc = await AppRelease.findOne({ key: 'delivery_android' }).lean().catch(() => null);

  if (!doc) {
    doc = await AppRelease.findOneAndUpdate(
      { key: 'delivery_android' },
      {
        $setOnInsert: {
          key: 'delivery_android',
          versionName: '1.0.2',
          versionCode: 102,
          minSupportedVersionCode: 100,
          apkUrl: DEFAULT_DELIVERY_APK_URL,
          playStoreUrl: '',
          releaseNotes: '',
          forceUpdate: false,
        },
      },
      { upsert: true, new: true },
    )
      .lean()
      .catch(() => null);
  }

  const versionName = doc?.versionName || '1.0.2';
  const versionCode = Number(doc?.versionCode ?? 102);
  const minSupportedVersionCode = Number(doc?.minSupportedVersionCode ?? 100);
  const apkUrl = (doc?.apkUrl || DEFAULT_DELIVERY_APK_URL).trim();
  const playStoreUrl = (doc?.playStoreUrl || '').trim();
  const releaseNotes = doc?.releaseNotes || '';
  const forceUpdate = Boolean(doc?.forceUpdate);

  return {
    appId: 'biz.eshopy.delivery',
    appName: 'E-Shopy Rider',
    versionName,
    versionCode,
    minSupportedVersionCode,
    apkUrl,
    playStoreUrl: playStoreUrl || undefined,
    downloadUrl: apkUrl || playStoreUrl || '',
    releaseNotes: releaseNotes || undefined,
    forceUpdate,
    isConfigured: Boolean(apkUrl || playStoreUrl),
    updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : undefined,
  };
}
