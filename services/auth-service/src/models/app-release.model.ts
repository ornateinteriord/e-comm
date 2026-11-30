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
  webVersion?: string;
  webBuild?: number;
  webBundleUrl?: string;
  minNativeVersionCode?: number;
  updatedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

export const DEFAULT_DELIVERY_APK_URL =
  'https://github.com/ornateinteriord/e-comm/releases/download/1.0.4/EShopyRider-1.0.4.apk';

export const DEFAULT_DELIVERY_RELEASE_NOTES = [
  '### What’s New & Fixed',
  '- Silent Over-The-Air (OTA) web bundle updates with automatic rollback protection',
  '- In-app background APK updater with live progress bar and direct install button',
  '- Release Notes update dialog with manual GitHub download link',
  '- Order alert bell always plays on Android Alarm audio stream',
].join('\n');

const GITHUB_REPO = process.env.DELIVERY_GITHUB_REPO || 'ornateinteriord/e-comm';
const GITHUB_SYNC_TTL_MS = 2 * 60 * 1000;
let lastGitHubSyncAt = 0;

interface GitHubReleaseItem {
  tag_name?: string;
  body?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: Array<{ name?: string; browser_download_url?: string }>;
}

interface ParsedGitHubSync {
  apkRelease?: {
    versionName: string;
    versionCode: number;
    apkUrl: string;
    releaseNotes: string;
  };
  otaRelease?: {
    webVersion: string;
    webBuild: number;
    webBundleUrl: string;
    minNativeVersionCode: number;
  };
}

function parseVersionCodeFromTag(tag: string): { versionName: string; versionCode: number } | null {
  const cleaned = tag.trim().replace(/^v/i, '').replace(/^rider-v/i, '');
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  const versionCode = major * 100 + minor * 10 + patch;
  return { versionName: `${major}.${minor}.${patch}`, versionCode };
}

function parseOtaMetadata(release: GitHubReleaseItem): ParsedGitHubSync['otaRelease'] | null {
  const zipAsset = release.assets?.find(
    (a) => a.name?.toLowerCase().endsWith('.zip') && a.browser_download_url,
  );
  if (!zipAsset?.browser_download_url) return null;

  const body = release.body || '';
  const tag = (release.tag_name || '').trim();

  // Check embedded metadata marker: <!-- ota:minNative=104;webBuild=1;webVersion=1.0.4+1 -->
  const metaMatch = body.match(
    /<!--\s*ota:minNative=(\d+);webBuild=(\d+);webVersion=([^\s>]+)\s*-->/i,
  );
  if (metaMatch) {
    return {
      minNativeVersionCode: Number(metaMatch[1]),
      webBuild: Number(metaMatch[2]),
      webVersion: metaMatch[3].trim(),
      webBundleUrl: zipAsset.browser_download_url,
    };
  }

  // Fallback tag format: ota-104-b1 or web-1.0.4+1
  const tagBuildMatch = tag.match(/(?:ota|web)-(\d+)(?:-b|\+)(\d+)/i);
  if (tagBuildMatch) {
    return {
      minNativeVersionCode: Number(tagBuildMatch[1]),
      webBuild: Number(tagBuildMatch[2]),
      webVersion: tag.replace(/^(?:ota|web)-/i, ''),
      webBundleUrl: zipAsset.browser_download_url,
    };
  }

  return null;
}

async function fetchLatestGitHubReleases(): Promise<ParsedGitHubSync | null> {
  if (process.env.DELIVERY_GITHUB_AUTO_SYNC === 'false') return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const resp = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=10`, {
      signal: controller.signal,
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'eshopy-auth-service',
      },
    });
    if (!resp.ok) return null;
    const list = (await resp.json()) as GitHubReleaseItem[];
    if (!Array.isArray(list)) return null;

    let bestApk: ParsedGitHubSync['apkRelease'];
    let bestOta: ParsedGitHubSync['otaRelease'];

    for (const rel of list) {
      if (!rel?.tag_name || rel.draft || rel.prerelease) continue;

      const apkAsset = rel.assets?.find(
        (a) => a.name?.toLowerCase().endsWith('.apk') && a.browser_download_url,
      );
      if (apkAsset?.browser_download_url) {
        const parsed = parseVersionCodeFromTag(rel.tag_name);
        if (parsed && (!bestApk || parsed.versionCode > bestApk.versionCode)) {
          bestApk = {
            versionName: parsed.versionName,
            versionCode: parsed.versionCode,
            apkUrl: apkAsset.browser_download_url,
            releaseNotes: (rel.body || '').trim(),
          };
        }
      }

      const ota = parseOtaMetadata(rel);
      if (ota && ota.webBuild > 0 && (!bestOta || ota.webBuild > bestOta.webBuild)) {
        bestOta = ota;
      }
    }

    return { apkRelease: bestApk, otaRelease: bestOta };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const appReleaseSchema = new Schema<IAppRelease>(
  {
    key: { type: String, required: true, unique: true, default: 'delivery_android' },
    versionName: { type: String, required: true, default: '1.0.4' },
    versionCode: { type: Number, required: true, default: 104 },
    minSupportedVersionCode: { type: Number, required: true, default: 100 },
    apkUrl: { type: String, default: DEFAULT_DELIVERY_APK_URL, trim: true },
    playStoreUrl: { type: String, default: '', trim: true },
    releaseNotes: { type: String, default: DEFAULT_DELIVERY_RELEASE_NOTES },
    forceUpdate: { type: Boolean, default: false },
    webVersion: { type: String, default: '', trim: true },
    webBuild: { type: Number, default: 0 },
    webBundleUrl: { type: String, default: '', trim: true },
    minNativeVersionCode: { type: Number, default: 104 },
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
        versionName: '1.0.4',
        versionCode: 104,
        minSupportedVersionCode: 100,
        apkUrl: DEFAULT_DELIVERY_APK_URL,
        playStoreUrl: '',
        releaseNotes: DEFAULT_DELIVERY_RELEASE_NOTES,
        forceUpdate: false,
        webVersion: '',
        webBuild: 0,
        webBundleUrl: '',
        minNativeVersionCode: 104,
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
          versionName: '1.0.4',
          versionCode: 104,
          minSupportedVersionCode: 100,
          apkUrl: DEFAULT_DELIVERY_APK_URL,
          playStoreUrl: '',
          releaseNotes: DEFAULT_DELIVERY_RELEASE_NOTES,
          forceUpdate: false,
          webVersion: '',
          webBuild: 0,
          webBundleUrl: '',
          minNativeVersionCode: 104,
        },
      },
      { upsert: true, new: true },
    )
      .lean()
      .catch(() => null);
  }

  // Periodically check GitHub Releases so newly published APKs and OTA zip bundles are picked up automatically.
  const now = Date.now();
  if (now - lastGitHubSyncAt > GITHUB_SYNC_TTL_MS) {
    lastGitHubSyncAt = now;
    const synced = await fetchLatestGitHubReleases();
    if (synced) {
      const updates: Record<string, unknown> = {};
      const dbVersionCode = Number(doc?.versionCode ?? 0);
      const dbWebBuild = Number(doc?.webBuild ?? 0);

      if (synced.apkRelease && synced.apkRelease.versionCode > dbVersionCode) {
        updates.versionName = synced.apkRelease.versionName;
        updates.versionCode = synced.apkRelease.versionCode;
        updates.apkUrl = synced.apkRelease.apkUrl;
        if (synced.apkRelease.releaseNotes) {
          updates.releaseNotes = synced.apkRelease.releaseNotes;
        }
        // Reset older OTA bundle when a newer APK supersedes it unless a newer OTA exists
        if (!synced.otaRelease || synced.otaRelease.minNativeVersionCode < synced.apkRelease.versionCode) {
          updates.webBuild = 0;
          updates.webVersion = '';
          updates.webBundleUrl = '';
          updates.minNativeVersionCode = synced.apkRelease.versionCode;
        }
      }

      if (
        synced.otaRelease &&
        synced.otaRelease.webBuild > dbWebBuild &&
        (!synced.apkRelease || synced.otaRelease.minNativeVersionCode >= synced.apkRelease.versionCode)
      ) {
        updates.webVersion = synced.otaRelease.webVersion;
        updates.webBuild = synced.otaRelease.webBuild;
        updates.webBundleUrl = synced.otaRelease.webBundleUrl;
        updates.minNativeVersionCode = synced.otaRelease.minNativeVersionCode;
      }

      if (Object.keys(updates).length > 0) {
        updates.updatedBy = 'github-auto-sync';
        const updatedDoc = await AppRelease.findOneAndUpdate(
          { key: 'delivery_android' },
          { $set: updates },
          { upsert: true, new: true },
        )
          .lean()
          .catch(() => null);
        if (updatedDoc) {
          doc = updatedDoc;
        }
      }
    }
  }

  const versionName = doc?.versionName || '1.0.4';
  const versionCode = Number(doc?.versionCode ?? 104);
  const minSupportedVersionCode = Number(doc?.minSupportedVersionCode ?? 100);
  const apkUrl = (doc?.apkUrl || DEFAULT_DELIVERY_APK_URL).trim();
  const playStoreUrl = (doc?.playStoreUrl || '').trim();
  const releaseNotes = doc?.releaseNotes || DEFAULT_DELIVERY_RELEASE_NOTES;
  const forceUpdate = Boolean(doc?.forceUpdate);
  const webVersion = (doc?.webVersion || '').trim();
  const webBuild = Number(doc?.webBuild ?? 0);
  const webBundleUrl = (doc?.webBundleUrl || '').trim();
  const minNativeVersionCode = Number(doc?.minNativeVersionCode ?? versionCode);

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
    webVersion: webVersion || undefined,
    webBuild: webBuild > 0 ? webBuild : undefined,
    webBundleUrl: webBundleUrl || undefined,
    minNativeVersionCode,
  };
}
