import mongoose, { Schema, Document } from 'mongoose';
import type { DeliveryAppReleaseHistoryItem, DeliveryAppReleaseInfo } from '@ornate/types';

export interface LeanAppRelease {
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
  highestSyncedApkCode?: number;
  highestSyncedOtaBuild?: number;
  activeReleaseKey?: string;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IAppRelease extends LeanAppRelease, Document {}

export interface IAppReleaseHistory extends Document {
  releaseKey: string;
  kind: 'apk' | 'ota' | 'rollback';
  versionName: string;
  versionCode: number;
  minSupportedVersionCode: number;
  apkUrl: string;
  playStoreUrl?: string;
  webVersion?: string;
  webBuild?: number;
  webBundleUrl?: string;
  minNativeVersionCode?: number;
  releaseNotes?: string;
  forceUpdate: boolean;
  githubTag?: string;
  publishedBy?: string;
  sourceReleaseKey?: string;
  publishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export const DEFAULT_DELIVERY_APK_URL = (
  process.env.DELIVERY_APK_URL ||
  'https://pub-2672d8e5cfda4a9193da020fa13dc9ac.r2.dev/E-Shopy-Rider.apk'
).trim();

function isLegacyGitHubApkUrl(url?: string): boolean {
  return Boolean(url && /github\.com\/[^/]+\/[^/]+\/releases\/download\//i.test(url));
}

export function resolvePreferredApkUrl(rawUrl?: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || isLegacyGitHubApkUrl(trimmed)) {
    return DEFAULT_DELIVERY_APK_URL;
  }
  return trimmed;
}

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
  published_at?: string;
  created_at?: string;
  assets?: Array<{ name?: string; browser_download_url?: string }>;
}

interface ParsedGitHubReleaseEntry {
  releaseKey: string;
  kind: 'apk' | 'ota';
  githubTag: string;
  versionName: string;
  versionCode: number;
  apkUrl: string;
  webVersion: string;
  webBuild: number;
  webBundleUrl: string;
  minNativeVersionCode: number;
  releaseNotes: string;
  publishedAt?: Date;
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

function parseOtaMetadata(release: GitHubReleaseItem): {
  webVersion: string;
  webBuild: number;
  webBundleUrl: string;
  minNativeVersionCode: number;
} | null {
  const zipAsset = release.assets?.find(
    (a) => a.name?.toLowerCase().endsWith('.zip') && a.browser_download_url,
  );
  if (!zipAsset?.browser_download_url) return null;

  const body = release.body || '';
  const tag = (release.tag_name || '').trim();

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

async function fetchGitHubReleasesHistory(): Promise<ParsedGitHubReleaseEntry[] | null> {
  if (process.env.DELIVERY_GITHUB_AUTO_SYNC === 'false') return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const resp = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=20`, {
      signal: controller.signal,
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'eshopy-auth-service',
      },
    });
    if (!resp.ok) return null;
    const list = (await resp.json()) as GitHubReleaseItem[];
    if (!Array.isArray(list)) return null;

    const entries: ParsedGitHubReleaseEntry[] = [];
    for (const rel of list) {
      if (!rel?.tag_name || rel.draft || rel.prerelease) continue;
      const publishedStr = rel.published_at || rel.created_at;
      const publishedAt = publishedStr ? new Date(publishedStr) : undefined;
      const notes = (rel.body || '').replace(/<!--\s*ota:[^>]+-->\s*/gi, '').trim();

      const apkAsset = rel.assets?.find(
        (a) => a.name?.toLowerCase().endsWith('.apk') && a.browser_download_url,
      );
      if (apkAsset?.browser_download_url) {
        const parsed = parseVersionCodeFromTag(rel.tag_name);
        if (parsed) {
          entries.push({
            releaseKey: `apk:${parsed.versionCode}`,
            kind: 'apk',
            githubTag: rel.tag_name,
            versionName: parsed.versionName,
            versionCode: parsed.versionCode,
            apkUrl: DEFAULT_DELIVERY_APK_URL,
            webVersion: '',
            webBuild: 0,
            webBundleUrl: '',
            minNativeVersionCode: parsed.versionCode,
            releaseNotes: notes,
            publishedAt,
          });
        }
      }

      const ota = parseOtaMetadata(rel);
      if (ota && ota.webBuild > 0) {
        const verBase = ota.webVersion.split('+')[0] || '1.0.4';
        entries.push({
          releaseKey: `ota:${rel.tag_name}`,
          kind: 'ota',
          githubTag: rel.tag_name,
          versionName: verBase,
          versionCode: ota.minNativeVersionCode,
          apkUrl: '',
          webVersion: ota.webVersion,
          webBuild: ota.webBuild,
          webBundleUrl: ota.webBundleUrl,
          minNativeVersionCode: ota.minNativeVersionCode,
          releaseNotes: notes,
          publishedAt,
        });
      }
    }

    return entries;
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
    highestSyncedApkCode: { type: Number, default: 0 },
    highestSyncedOtaBuild: { type: Number, default: 0 },
    activeReleaseKey: { type: String, default: '' },
    updatedBy: { type: String },
  },
  { timestamps: true, collection: 'app_releases' },
);

const appReleaseHistorySchema = new Schema<IAppReleaseHistory>(
  {
    releaseKey: { type: String, required: true, unique: true },
    kind: { type: String, enum: ['apk', 'ota', 'rollback'], required: true },
    versionName: { type: String, required: true },
    versionCode: { type: Number, required: true },
    minSupportedVersionCode: { type: Number, default: 100 },
    apkUrl: { type: String, default: '', trim: true },
    playStoreUrl: { type: String, default: '', trim: true },
    webVersion: { type: String, default: '', trim: true },
    webBuild: { type: Number, default: 0 },
    webBundleUrl: { type: String, default: '', trim: true },
    minNativeVersionCode: { type: Number, default: 100 },
    releaseNotes: { type: String, default: '' },
    forceUpdate: { type: Boolean, default: false },
    githubTag: { type: String, default: '' },
    publishedBy: { type: String, default: 'github-auto-sync' },
    sourceReleaseKey: { type: String, default: '' },
    publishedAt: { type: Date },
  },
  { timestamps: true, collection: 'app_release_history' },
);

appReleaseHistorySchema.index({ publishedAt: -1, versionCode: -1, webBuild: -1 });
appReleaseHistorySchema.index({ webBuild: -1 });

export const AppRelease = mongoose.model<IAppRelease>('AppRelease', appReleaseSchema, 'app_releases');
export const AppReleaseHistory = mongoose.model<IAppReleaseHistory>(
  'AppReleaseHistory',
  appReleaseHistorySchema,
  'app_release_history',
);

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

export async function syncGitHubReleasesToHistory(force = false): Promise<LeanAppRelease | null> {
  let doc: LeanAppRelease | null = await AppRelease.findOne({ key: 'delivery_android' }).lean<LeanAppRelease>().catch(() => null);
  if (!doc) {
    await ensureDefaultDeliveryAppRelease();
    doc = await AppRelease.findOne({ key: 'delivery_android' }).lean<LeanAppRelease>().catch(() => null);
  }

  const needsBackfill = Boolean(
    await AppReleaseHistory.exists({ publishedAt: { $exists: false } }).catch(() => null),
  );
  const now = Date.now();
  if (!force && !needsBackfill && now - lastGitHubSyncAt <= GITHUB_SYNC_TTL_MS) {
    return doc;
  }
  lastGitHubSyncAt = now;

  const ghEntries = await fetchGitHubReleasesHistory();
  if (!ghEntries || ghEntries.length === 0) {
    return doc;
  }

  let bestNewApk: ParsedGitHubReleaseEntry | undefined;
  let bestNewOta: ParsedGitHubReleaseEntry | undefined;
  const knownHighestApk = Number(doc?.highestSyncedApkCode ?? doc?.versionCode ?? 0);
  const knownHighestOta = Number(doc?.highestSyncedOtaBuild ?? doc?.webBuild ?? 0);
  const currentMinNative = Number(doc?.minNativeVersionCode ?? doc?.versionCode ?? 0);
  const existingKeys = new Set(
    (await AppReleaseHistory.find({}).select('releaseKey').lean()).map((r) => r.releaseKey),
  );

  const bulkOps = ghEntries.map((entry) => ({
    updateOne: {
      filter: { releaseKey: entry.releaseKey },
      update: {
        $setOnInsert: {
          releaseKey: entry.releaseKey,
          kind: entry.kind,
          versionName: entry.versionName,
          versionCode: entry.versionCode,
          minSupportedVersionCode: 100,
          apkUrl: entry.apkUrl,
          webVersion: entry.webVersion,
          webBuild: entry.webBuild,
          webBundleUrl: entry.webBundleUrl,
          minNativeVersionCode: entry.minNativeVersionCode,
          releaseNotes: entry.releaseNotes,
          forceUpdate: false,
          githubTag: entry.githubTag,
          publishedBy: 'github-auto-sync',
        },
        ...(entry.publishedAt ? { $set: { publishedAt: entry.publishedAt } } : {}),
      },
      upsert: true,
    },
  }));

  if (bulkOps.length > 0) {
    await AppReleaseHistory.bulkWrite(bulkOps, { ordered: false }).catch(() => undefined);
  }

  for (const entry of ghEntries) {
    const isUnseenRelease = !existingKeys.has(entry.releaseKey);

    if (entry.kind === 'apk' && entry.versionCode > knownHighestApk) {
      if (!bestNewApk || entry.versionCode > bestNewApk.versionCode) {
        bestNewApk = entry;
      }
    }
    const otaIsForNewerNative =
      entry.kind === 'ota' && entry.minNativeVersionCode > Math.max(currentMinNative, knownHighestApk);
    const otaIsBrandNew =
      entry.kind === 'ota' &&
      isUnseenRelease &&
      entry.minNativeVersionCode >= Math.max(currentMinNative, knownHighestApk);
    if (entry.kind === 'ota' && (entry.webBuild > knownHighestOta || otaIsForNewerNative || otaIsBrandNew)) {
      if (
        !bestNewOta ||
        entry.minNativeVersionCode > bestNewOta.minNativeVersionCode ||
        (entry.minNativeVersionCode === bestNewOta.minNativeVersionCode && entry.webBuild > bestNewOta.webBuild)
      ) {
        bestNewOta = entry;
      }
    }
  }

  const updates: Record<string, unknown> = {};
  if (doc && isLegacyGitHubApkUrl(doc.apkUrl)) {
    updates.apkUrl = DEFAULT_DELIVERY_APK_URL;
  }
  if (bestNewApk) {
    updates.versionName = bestNewApk.versionName;
    updates.versionCode = bestNewApk.versionCode;
    updates.apkUrl = resolvePreferredApkUrl(doc?.apkUrl);
    updates.highestSyncedApkCode = bestNewApk.versionCode;
    updates.activeReleaseKey = bestNewApk.releaseKey;
    if (bestNewApk.releaseNotes) {
      updates.releaseNotes = bestNewApk.releaseNotes;
    }
    if (!bestNewOta || bestNewOta.minNativeVersionCode < bestNewApk.versionCode) {
      updates.webBuild = 0;
      updates.webVersion = '';
      updates.webBundleUrl = '';
      updates.minNativeVersionCode = bestNewApk.versionCode;
      updates.highestSyncedOtaBuild = 0;
    }
  }

  const targetApkCode = bestNewApk ? bestNewApk.versionCode : Number(doc?.versionCode ?? 104);
  if (bestNewOta && bestNewOta.minNativeVersionCode >= targetApkCode) {
    // Ensure monotonic webBuild stays above any prior rollback build
    const nextWebBuild = Math.max(bestNewOta.webBuild, Number(doc?.webBuild ?? 0) + 1);
    updates.webVersion = bestNewOta.webVersion;
    updates.webBuild = bestNewOta.webBuild > Number(doc?.webBuild ?? 0) ? bestNewOta.webBuild : nextWebBuild;
    updates.webBundleUrl = bestNewOta.webBundleUrl;
    updates.minNativeVersionCode = bestNewOta.minNativeVersionCode;
    updates.highestSyncedOtaBuild = Math.max(knownHighestOta, bestNewOta.webBuild);
    updates.activeReleaseKey = bestNewOta.releaseKey;
    if (bestNewOta.releaseNotes) {
      updates.releaseNotes = bestNewOta.releaseNotes;
    }
  }

  if (Object.keys(updates).length > 0) {
    updates.updatedBy = 'github-auto-sync';
    const updatedDoc = await AppRelease.findOneAndUpdate(
      { key: 'delivery_android' },
      { $set: updates },
      { upsert: true, new: true },
    )
      .lean<LeanAppRelease>()
      .catch(() => null);
    if (updatedDoc) {
      doc = updatedDoc;
    }
  }

  return doc;
}

export function serializeReleaseInfo(doc: LeanAppRelease | null): DeliveryAppReleaseInfo {
  const versionName = doc?.versionName || '1.0.9';
  const versionCode = Number(doc?.versionCode ?? 109);
  const minSupportedVersionCode = Number(doc?.minSupportedVersionCode ?? 100);
  const apkUrl = resolvePreferredApkUrl(doc?.apkUrl);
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

export async function getDeliveryAppReleaseInfo(): Promise<DeliveryAppReleaseInfo> {
  const doc = await syncGitHubReleasesToHistory(false);
  return serializeReleaseInfo(doc);
}

export async function getDeliveryAppReleaseHistory(
  forceSync = false,
): Promise<{ current: DeliveryAppReleaseInfo; history: DeliveryAppReleaseHistoryItem[] }> {
  const currentDoc = await syncGitHubReleasesToHistory(forceSync);
  const rawRows = await AppReleaseHistory.find({}).limit(100).lean();

  // Sort newest first:
  // 1) Actual publishedAt timestamp (if present and distinct)
  // 2) Higher APK versionCode, then higher OTA webBuild (1.0.4+2 > 1.0.4+1 > v1.0.4 > v1.0.3 > v1.0.2 > v1.0.1)
  const rows = [...rawRows].sort((a, b) => {
    const timeA = new Date(a.publishedAt || a.createdAt).getTime();
    const timeB = new Date(b.publishedAt || b.createdAt).getTime();
    if (timeA !== timeB) return timeB - timeA;
    if (b.versionCode !== a.versionCode) return b.versionCode - a.versionCode;
    return Number(b.webBuild ?? 0) - Number(a.webBuild ?? 0);
  });

  const currentWebUrl = (currentDoc?.webBundleUrl || '').trim();
  const currentWebVer = (currentDoc?.webVersion || '').trim();
  const currentApkCode = Number(currentDoc?.versionCode ?? 0);
  const activeKey = (currentDoc?.activeReleaseKey || '').trim();

  const history: DeliveryAppReleaseHistoryItem[] = rows.map((row) => {
    const isCurrentActive = activeKey
      ? row.releaseKey === activeKey
      : currentWebUrl
        ? row.webBundleUrl === currentWebUrl && row.webVersion === currentWebVer
        : row.kind === 'apk' && row.versionCode === currentApkCode;

    const displayDate = row.publishedAt || row.createdAt;
    return {
      id: String(row._id),
      releaseKey: row.releaseKey,
      kind: row.kind,
      versionName: row.versionName,
      versionCode: Number(row.versionCode),
      minSupportedVersionCode: Number(row.minSupportedVersionCode ?? 100),
      apkUrl: row.kind === 'ota' ? (row.apkUrl || '') : resolvePreferredApkUrl(row.apkUrl),
      playStoreUrl: row.playStoreUrl || undefined,
      webVersion: row.webVersion || undefined,
      webBuild: row.webBuild ? Number(row.webBuild) : undefined,
      webBundleUrl: row.webBundleUrl || undefined,
      minNativeVersionCode: row.minNativeVersionCode ? Number(row.minNativeVersionCode) : undefined,
      releaseNotes: row.releaseNotes || undefined,
      forceUpdate: Boolean(row.forceUpdate),
      githubTag: row.githubTag || undefined,
      publishedBy: row.publishedBy || undefined,
      sourceReleaseKey: row.sourceReleaseKey || undefined,
      isCurrentActive,
      createdAt: displayDate ? new Date(displayDate).toISOString() : new Date().toISOString(),
    };
  });

  return {
    current: serializeReleaseInfo(currentDoc),
    history,
  };
}

export async function rollbackDeliveryAppRelease(params: {
  historyId?: string;
  releaseKey?: string;
  actorEmail?: string;
}): Promise<{ current: DeliveryAppReleaseInfo; history: DeliveryAppReleaseHistoryItem[]; summary: string }> {
  const target = params.historyId
    ? await AppReleaseHistory.findById(params.historyId).lean()
    : params.releaseKey
      ? await AppReleaseHistory.findOne({ releaseKey: params.releaseKey }).lean()
      : null;

  if (!target) {
    throw new Error('Selected release version was not found in history.');
  }

  const [currentDoc, maxHistoryWebRow] = await Promise.all([
    AppRelease.findOne({ key: 'delivery_android' }).lean(),
    AppReleaseHistory.findOne({})
      .sort({ webBuild: -1 })
      .select('webBuild')
      .lean(),
  ]);

  const currentMaxWebBuild = Math.max(
    Number(currentDoc?.webBuild ?? 0),
    Number(currentDoc?.highestSyncedOtaBuild ?? 0),
    Number(maxHistoryWebRow?.webBuild ?? 0),
  );

  const rollbackTargetKey = target.sourceReleaseKey || target.releaseKey;
  let summary = '';
  const setFields: Record<string, unknown> = {
    updatedBy: params.actorEmail || 'Admin',
    activeReleaseKey: rollbackTargetKey,
  };

  if (target.webBundleUrl && /^https?:\/\//i.test(target.webBundleUrl)) {
    // Monotonic webBuild ensures devices already on a newer webBuild still accept the rollback bundle
    const nextWebBuild = currentMaxWebBuild + 1;
    const labelVersion = target.webVersion || `${target.versionName}+${target.webBuild || 0}`;

    setFields.webVersion = labelVersion;
    setFields.webBuild = nextWebBuild;
    setFields.webBundleUrl = target.webBundleUrl;
    setFields.minNativeVersionCode = Number(target.minNativeVersionCode ?? target.versionCode ?? 104);
    setFields.highestSyncedOtaBuild = nextWebBuild;
    if (target.releaseNotes) {
      setFields.releaseNotes = target.releaseNotes;
    }

    await AppReleaseHistory.create({
      releaseKey: `rollback:${Date.now()}`,
      kind: 'rollback',
      versionName: target.versionName,
      versionCode: target.versionCode,
      minSupportedVersionCode: target.minSupportedVersionCode ?? 100,
      apkUrl: resolvePreferredApkUrl(currentDoc?.apkUrl),
      webVersion: labelVersion,
      webBuild: nextWebBuild,
      webBundleUrl: target.webBundleUrl,
      minNativeVersionCode: Number(target.minNativeVersionCode ?? target.versionCode ?? 104),
      releaseNotes: `Rolled back OTA bundle to ${labelVersion}`,
      forceUpdate: false,
      publishedBy: params.actorEmail || 'Admin',
      sourceReleaseKey: rollbackTargetKey,
      publishedAt: new Date(),
    });

    summary = `Rolled back OTA to ${labelVersion} (dispatched as monotonic build #${nextWebBuild} so active phones update automatically).`;
  } else {
    // APK release rollback
    setFields.versionName = target.versionName;
    setFields.versionCode = target.versionCode;
    setFields.minSupportedVersionCode = target.minSupportedVersionCode ?? 100;
    setFields.apkUrl = resolvePreferredApkUrl(target.apkUrl || currentDoc?.apkUrl);
    setFields.playStoreUrl = target.playStoreUrl || '';
    setFields.releaseNotes = target.releaseNotes || '';
    setFields.forceUpdate = Boolean(target.forceUpdate);
    setFields.webVersion = '';
    setFields.webBuild = 0;
    setFields.webBundleUrl = '';
    setFields.minNativeVersionCode = target.versionCode;

    await AppReleaseHistory.create({
      releaseKey: `rollback:${Date.now()}`,
      kind: 'rollback',
      versionName: target.versionName,
      versionCode: target.versionCode,
      minSupportedVersionCode: target.minSupportedVersionCode ?? 100,
      apkUrl: setFields.apkUrl as string,
      releaseNotes: `Rolled back APK target to v${target.versionName} (${target.versionCode})`,
      forceUpdate: Boolean(target.forceUpdate),
      publishedBy: params.actorEmail || 'Admin',
      sourceReleaseKey: rollbackTargetKey,
      publishedAt: new Date(),
    });

    summary = `Rolled back active APK target to v${target.versionName} (Build ${target.versionCode}).`;
  }

  await AppRelease.findOneAndUpdate(
    { key: 'delivery_android' },
    { $set: setFields },
    { upsert: true, new: true },
  );

  const refreshed = await getDeliveryAppReleaseHistory(false);
  return { ...refreshed, summary };
}
