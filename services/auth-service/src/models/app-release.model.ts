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
  'https://github.com/ornateinteriord/e-comm/releases/download/1.0.3/EShopyRider-1.0.3.apk';

export const DEFAULT_DELIVERY_RELEASE_NOTES = [
  '### What’s New & Fixed',
  '- In-app background APK updater with live progress bar and direct install button',
  '- Update dialog shows release notes, fixed issues, and manual GitHub download link',
  '- Order alert bell always plays on Android Alarm audio stream (works even in Silent/Vibrate)',
  '- Non-blocking overlay permission on Android 14+ with Restricted Settings guide',
  '- Local offline MapLibre route map bundle inside the app',
].join('\n');

const GITHUB_REPO = process.env.DELIVERY_GITHUB_REPO || 'ornateinteriord/e-comm';
const GITHUB_SYNC_TTL_MS = 2 * 60 * 1000;
let lastGitHubSyncAt = 0;

interface ParsedGitHubRelease {
  versionName: string;
  versionCode: number;
  apkUrl: string;
  releaseNotes: string;
}

function parseVersionCodeFromTag(tag: string): { versionName: string; versionCode: number } | null {
  const cleaned = tag.trim().replace(/^v/i, '').replace(/^rider-v/i, '');
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  // Matches repo convention: 1.0.0 -> 100, 1.0.1 -> 101, 1.0.2 -> 102, 1.0.3 -> 103
  const versionCode = major * 100 + minor * 10 + patch;
  return { versionName: `${major}.${minor}.${patch}`, versionCode };
}

async function fetchLatestGitHubRelease(): Promise<ParsedGitHubRelease | null> {
  if (process.env.DELIVERY_GITHUB_AUTO_SYNC === 'false') return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const resp = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      signal: controller.signal,
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'eshopy-auth-service',
      },
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      tag_name?: string;
      body?: string;
      draft?: boolean;
      prerelease?: boolean;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };
    if (!data?.tag_name || data.draft || data.prerelease) return null;

    const parsed = parseVersionCodeFromTag(data.tag_name);
    if (!parsed) return null;

    const apkAsset = data.assets?.find(
      (a) => a.name?.toLowerCase().endsWith('.apk') && a.browser_download_url,
    );
    if (!apkAsset?.browser_download_url) return null;

    return {
      versionName: parsed.versionName,
      versionCode: parsed.versionCode,
      apkUrl: apkAsset.browser_download_url,
      releaseNotes: (data.body || '').trim(),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const appReleaseSchema = new Schema<IAppRelease>(
  {
    key: { type: String, required: true, unique: true, default: 'delivery_android' },
    versionName: { type: String, required: true, default: '1.0.3' },
    versionCode: { type: Number, required: true, default: 103 },
    minSupportedVersionCode: { type: Number, required: true, default: 100 },
    apkUrl: { type: String, default: DEFAULT_DELIVERY_APK_URL, trim: true },
    playStoreUrl: { type: String, default: '', trim: true },
    releaseNotes: { type: String, default: DEFAULT_DELIVERY_RELEASE_NOTES },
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
        versionName: '1.0.3',
        versionCode: 103,
        minSupportedVersionCode: 100,
        apkUrl: DEFAULT_DELIVERY_APK_URL,
        playStoreUrl: '',
        releaseNotes: DEFAULT_DELIVERY_RELEASE_NOTES,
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
          versionName: '1.0.3',
          versionCode: 103,
          minSupportedVersionCode: 100,
          apkUrl: DEFAULT_DELIVERY_APK_URL,
          playStoreUrl: '',
          releaseNotes: DEFAULT_DELIVERY_RELEASE_NOTES,
          forceUpdate: false,
        },
      },
      { upsert: true, new: true },
    )
      .lean()
      .catch(() => null);
  }

  // Periodically check GitHub Latest Release so newly published APKs are picked up automatically.
  const now = Date.now();
  if (now - lastGitHubSyncAt > GITHUB_SYNC_TTL_MS) {
    lastGitHubSyncAt = now;
    const ghRelease = await fetchLatestGitHubRelease();
    const dbVersionCode = Number(doc?.versionCode ?? 0);
    if (ghRelease && ghRelease.versionCode > dbVersionCode) {
      const updatedDoc = await AppRelease.findOneAndUpdate(
        { key: 'delivery_android' },
        {
          $set: {
            versionName: ghRelease.versionName,
            versionCode: ghRelease.versionCode,
            apkUrl: ghRelease.apkUrl,
            ...(ghRelease.releaseNotes ? { releaseNotes: ghRelease.releaseNotes } : {}),
            updatedBy: 'github-auto-sync',
          },
        },
        { upsert: true, new: true },
      )
        .lean()
        .catch(() => null);
      if (updatedDoc) {
        doc = updatedDoc;
      }
    }
  }

  const versionName = doc?.versionName || '1.0.3';
  const versionCode = Number(doc?.versionCode ?? 103);
  const minSupportedVersionCode = Number(doc?.minSupportedVersionCode ?? 100);
  const apkUrl = (doc?.apkUrl || DEFAULT_DELIVERY_APK_URL).trim();
  const playStoreUrl = (doc?.playStoreUrl || '').trim();
  const releaseNotes = doc?.releaseNotes || DEFAULT_DELIVERY_RELEASE_NOTES;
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
