import { useCallback, useEffect, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import type { DeliveryAppReleaseInfo } from '@ornate/types';
import {
  INITIAL_DOWNLOAD_STATE,
  useDeliveryAppReleaseStore,
  type ApkDownloadState,
  type OtaBundleState,
} from '../store/appRelease.store';

export type { ApkDownloadState, OtaBundleState };

interface AppUpdateNativePlugin {
  getDownloadStatus(options?: { versionCode?: number }): Promise<ApkDownloadState>;
  startDownload(options: {
    apkUrl: string;
    versionCode: number;
    versionName: string;
  }): Promise<ApkDownloadState>;
  cancelDownload(): Promise<void>;
  installDownloadedApk(options?: { versionCode?: number }): Promise<{
    started: boolean;
    needsPermission: boolean;
    error?: string;
  }>;
  getOtaStatus(): Promise<OtaBundleState>;
  notifyOtaReady(): Promise<OtaBundleState>;
  startOtaUpdate(options: {
    webBundleUrl: string;
    webBuild: number;
    webVersion: string;
    minNativeVersionCode: number;
  }): Promise<OtaBundleState>;
  applyStagedOtaNow(): Promise<void>;
  addListener(
    eventName: 'apkDownloadProgress',
    listenerFunc: (state: ApkDownloadState) => void,
  ): Promise<{ remove: () => Promise<void> }>;
  addListener(
    eventName: 'otaUpdateStatus',
    listenerFunc: (state: OtaBundleState) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

const AppUpdateNative = registerPlugin<AppUpdateNativePlugin>('AppUpdate');

const APPLIED_OTA_KEY = 'eshopy_ota_applied_build';

let nativeListenersAttached = false;
let otaReadySignaled = false;
let prevGlobalStatus: ApkDownloadState['status'] = 'idle';
let autoInstallArmed = false;
let lastResumeFetchAt = 0;
let autoApplyInFlightForBuild: number | null = null;

function getAppliedBuildMarker(): number {
  try {
    return Number(localStorage.getItem(APPLIED_OTA_KEY) || '0') || 0;
  } catch {
    return 0;
  }
}

function setAppliedBuildMarker(buildNum: number): void {
  try {
    if (buildNum <= 0) {
      localStorage.removeItem(APPLIED_OTA_KEY);
    } else {
      localStorage.setItem(APPLIED_OTA_KEY, String(buildNum));
    }
  } catch {
    // Ignore storage errors
  }
}

export async function notifyNativeOtaBundleReady(): Promise<void> {
  if (!Capacitor.isNativePlatform() || otaReadySignaled) return;
  otaReadySignaled = true;
  try {
    const next = await AppUpdateNative.notifyOtaReady();
    if (next.activeWebBuild === 0 && next.status === 'idle') {
      setAppliedBuildMarker(0);
    } else if (next.activeWebBuild > 0 && next.status === 'staged') {
      setAppliedBuildMarker(next.activeWebBuild);
    }
    useDeliveryAppReleaseStore.getState().setOtaState(next);
  } catch {
    // Ignore on older shells without OTA support
  }
}

export const DEFAULT_R2_APK_URL =
  'https://pub-2672d8e5cfda4a9193da020fa13dc9ac.r2.dev/E-Shopy-Rider.apk';

function isLegacyGitHubApkUrl(url?: string): boolean {
  return Boolean(url && /github\.com\/[^/]+\/[^/]+\/releases\/download\//i.test(url));
}

function resolveBackendDownloadUrl(release?: DeliveryAppReleaseInfo | null): string {
  const apkUrl = release?.apkUrl?.trim();
  if (apkUrl && !isLegacyGitHubApkUrl(apkUrl)) {
    return apkUrl;
  }
  if (release?.playStoreUrl?.trim()) {
    return release.playStoreUrl.trim();
  }
  return DEFAULT_R2_APK_URL;
}

export interface UseAppReleaseUpdaterOptions {
  /**
   * When true, any downloaded OTA bundle applies automatically without showing
   * a manual "Apply Now" prompt. Set false while on an active delivery or ring.
   */
  canAutoApplyOta?: boolean;
}

export function useAppReleaseUpdater(options: UseAppReleaseUpdaterOptions = {}) {
  const { canAutoApplyOta = false } = options;
  const isNative = Capacitor.isNativePlatform();
  const [installedBuild, setInstalledBuild] = useState<number>(105);
  const [installedVersion, setInstalledVersion] = useState<string>('1.0.5');

  const releaseInfo = useDeliveryAppReleaseStore((s) => s.releaseInfo);
  const isLoading = useDeliveryAppReleaseStore((s) => s.isLoading);
  const downloadState = useDeliveryAppReleaseStore((s) => s.downloadState);
  const otaState = useDeliveryAppReleaseStore((s) => s.otaState);
  const installerNotice = useDeliveryAppReleaseStore((s) => s.installerNotice);
  const manualDialogOpen = useDeliveryAppReleaseStore((s) => s.manualDialogOpen);
  const dismissedForVersion = useDeliveryAppReleaseStore((s) => s.dismissedForVersion);
  const fetchReleaseOnce = useDeliveryAppReleaseStore((s) => s.fetchReleaseOnce);
  const refetch = useDeliveryAppReleaseStore((s) => s.refreshRelease);
  const setDownloadState = useDeliveryAppReleaseStore((s) => s.setDownloadState);
  const setOtaState = useDeliveryAppReleaseStore((s) => s.setOtaState);
  const setInstallerNotice = useDeliveryAppReleaseStore((s) => s.setInstallerNotice);
  const openUpdateDialog = useDeliveryAppReleaseStore((s) => s.openUpdateDialog);
  const closeUpdateDialogStore = useDeliveryAppReleaseStore((s) => s.closeUpdateDialog);

  useEffect(() => {
    void fetchReleaseOnce();
  }, [fetchReleaseOnce]);

  useEffect(() => {
    if (!isNative) return;
    App.getInfo()
      .then((info) => {
        setInstalledVersion(info.version || '1.0.5');
        const parsedBuild = Number(info.build);
        if (!Number.isNaN(parsedBuild) && parsedBuild > 0) {
          setInstalledBuild(parsedBuild);
        }
      })
      .catch(() => undefined);
  }, [isNative]);

  const resolvedDownloadUrl = resolveBackendDownloadUrl(releaseInfo);
  const manualDownloadUrl = resolvedDownloadUrl || DEFAULT_R2_APK_URL;
  const hasNativeUpdate = Boolean(
    isNative &&
      releaseInfo &&
      releaseInfo.versionCode > installedBuild &&
      resolvedDownloadUrl,
  );
  const isForceUpdate = Boolean(
    hasNativeUpdate &&
      releaseInfo &&
      (releaseInfo.forceUpdate || installedBuild < releaseInfo.minSupportedVersionCode),
  );

  const syncNativeStatuses = useCallback(async () => {
    if (!isNative) return;
    try {
      const targetCode = useDeliveryAppReleaseStore.getState().releaseInfo?.versionCode || 0;
      const [apkStatus, otaStatus] = await Promise.all([
        AppUpdateNative.getDownloadStatus({ versionCode: targetCode }),
        AppUpdateNative.getOtaStatus().catch(() => null),
      ]);
      const validApkUpdate =
        targetCode > installedBuild &&
        (apkStatus.versionCode === 0 || apkStatus.versionCode === targetCode);
      const cleanApkStatus = validApkUpdate ? apkStatus : INITIAL_DOWNLOAD_STATE;
      prevGlobalStatus = cleanApkStatus.status;
      setDownloadState(cleanApkStatus);
      if (otaStatus) {
        setOtaState(otaStatus);
      }
    } catch {
      // Ignore on web or older native shells without AppUpdatePlugin
    }
  }, [isNative, installedBuild, setDownloadState, setOtaState]);

  useEffect(() => {
    if (!isNative) return;
    if (!hasNativeUpdate && downloadState.status !== 'idle') {
      autoInstallArmed = false;
      prevGlobalStatus = 'idle';
      setDownloadState(INITIAL_DOWNLOAD_STATE);
    }
  }, [isNative, hasNativeUpdate, downloadState.status, setDownloadState]);

  const installDownloadedUpdate = useCallback(async () => {
    if (!isNative) return false;
    setInstallerNotice(null);
    const storeState = useDeliveryAppReleaseStore.getState();
    const targetCode =
      storeState.releaseInfo?.versionCode || storeState.downloadState.versionCode;
    try {
      const res = await AppUpdateNative.installDownloadedApk({ versionCode: targetCode });
      if (res.needsPermission) {
        setInstallerNotice(
          'Please enable "Allow from this source" in Android Settings, then return and tap Install Update.',
        );
        await syncNativeStatuses();
        return false;
      }
      if (res.error) {
        setInstallerNotice(res.error);
        await syncNativeStatuses();
        return false;
      }
      return Boolean(res.started);
    } catch {
      setInstallerNotice('Could not launch Android package installer. Try Direct Browser Download.');
      return false;
    }
  }, [isNative, setInstallerNotice, syncNativeStatuses]);

  useEffect(() => {
    if (!isNative) return;
    void syncNativeStatuses();

    if (nativeListenersAttached) return;
    nativeListenersAttached = true;

    AppUpdateNative.addListener('apkDownloadProgress', (next) => {
      const prev = prevGlobalStatus;
      prevGlobalStatus = next.status;
      useDeliveryAppReleaseStore.getState().setDownloadState(next);

      if (prev === 'downloading' && next.status === 'ready' && autoInstallArmed) {
        autoInstallArmed = false;
        void AppUpdateNative.installDownloadedApk({ versionCode: next.versionCode })
          .then((res) => {
            if (res.needsPermission) {
              useDeliveryAppReleaseStore
                .getState()
                .setInstallerNotice(
                  'Please enable "Allow from this source" in Android Settings, then return and tap Install Update.',
                );
            } else if (res.error) {
              useDeliveryAppReleaseStore.getState().setInstallerNotice(res.error);
            }
          })
          .catch(() => undefined);
      }
    }).catch(() => undefined);

    AppUpdateNative.addListener('otaUpdateStatus', (next) => {
      useDeliveryAppReleaseStore.getState().setOtaState(next);
    }).catch(() => undefined);

    App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void syncNativeStatuses();
        const now = Date.now();
        if (now - lastResumeFetchAt > 30_000) {
          lastResumeFetchAt = now;
          void useDeliveryAppReleaseStore.getState().refreshRelease();
        }
      }
    }).catch(() => undefined);
  }, [isNative, syncNativeStatuses, releaseInfo?.versionCode]);

  // Periodic background check every 3 minutes so Admin rollbacks / OTA pushes apply automatically
  useEffect(() => {
    if (!isNative) return;
    const interval = window.setInterval(() => {
      void useDeliveryAppReleaseStore.getState().refreshRelease();
    }, 3 * 60_000);
    return () => window.clearInterval(interval);
  }, [isNative]);

  // Silent OTA Web Bundle download
  useEffect(() => {
    if (!isNative || !releaseInfo?.webBundleUrl || !releaseInfo.webBuild) return;
    const minNative = releaseInfo.minNativeVersionCode ?? 0;
    if (minNative > 0 && installedBuild < minNative) {
      return;
    }
    if (
      releaseInfo.webBuild <= Math.max(otaState.activeWebBuild, otaState.stagedWebBuild) ||
      releaseInfo.webBuild === otaState.failedWebBuild ||
      otaState.status === 'downloading'
    ) {
      return;
    }
    if (isForceUpdate) return;

    AppUpdateNative.startOtaUpdate({
      webBundleUrl: releaseInfo.webBundleUrl,
      webBuild: releaseInfo.webBuild,
      webVersion: releaseInfo.webVersion || `build-${releaseInfo.webBuild}`,
      minNativeVersionCode: minNative,
    })
      .then((next) => setOtaState(next))
      .catch(() => undefined);
  }, [
    isNative,
    isForceUpdate,
    installedBuild,
    releaseInfo?.webBundleUrl,
    releaseInfo?.webBuild,
    releaseInfo?.webVersion,
    releaseInfo?.minNativeVersionCode,
    otaState.activeWebBuild,
    otaState.stagedWebBuild,
    otaState.failedWebBuild,
    otaState.status,
    setOtaState,
  ]);

  const stagedBuildNum = otaState.stagedWebBuild || 0;
  const alreadyAppliedThisSession =
    stagedBuildNum > 0 && getAppliedBuildMarker() === stagedBuildNum;

  const isOtaStagedPendingApply = Boolean(
    isNative &&
      otaState.status === 'staged' &&
      stagedBuildNum > 0 &&
      !alreadyAppliedThisSession &&
      !hasNativeUpdate,
  );

  // Automatically apply newly staged OTA bundle without waiting for user permission
  // (only deferred while actively on a delivery trip or ringing on incoming order).
  useEffect(() => {
    if (!canAutoApplyOta || !isOtaStagedPendingApply || stagedBuildNum <= 0) return;
    if (autoApplyInFlightForBuild === stagedBuildNum) return;

    autoApplyInFlightForBuild = stagedBuildNum;
    setAppliedBuildMarker(stagedBuildNum);

    AppUpdateNative.applyStagedOtaNow().catch(() => {
      autoApplyInFlightForBuild = null;
      setAppliedBuildMarker(0);
    });
  }, [canAutoApplyOta, isOtaStagedPendingApply, stagedBuildNum]);

  const applyStagedOtaNow = useCallback(async () => {
    if (!isNative) return;
    if (stagedBuildNum > 0) {
      setAppliedBuildMarker(stagedBuildNum);
    }
    await AppUpdateNative.applyStagedOtaNow().catch(() => {
      setAppliedBuildMarker(0);
    });
  }, [isNative, stagedBuildNum]);

  const openManualDownload = useCallback(async () => {
    const url = manualDownloadUrl || resolvedDownloadUrl || DEFAULT_R2_APK_URL;
    if (!url) return false;
    if (isNative) {
      await Browser.open({ url });
      return true;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  }, [manualDownloadUrl, resolvedDownloadUrl, isNative]);

  const startInAppDownload = useCallback(async () => {
    const targetUrl = resolvedDownloadUrl || DEFAULT_R2_APK_URL;
    if (!releaseInfo) {
      return openManualDownload();
    }
    if (!isNative) {
      return openManualDownload();
    }

    if (!releaseInfo.apkUrl && releaseInfo.playStoreUrl) {
      return openManualDownload();
    }

    setInstallerNotice(null);
    autoInstallArmed = true;
    try {
      const next = await AppUpdateNative.startDownload({
        apkUrl: targetUrl,
        versionCode: releaseInfo.versionCode,
        versionName: releaseInfo.versionName,
      });
      prevGlobalStatus = next.status;
      setDownloadState(next);
      if (next.status === 'ready') {
        autoInstallArmed = false;
        await installDownloadedUpdate();
      }
      return true;
    } catch {
      autoInstallArmed = false;
      return openManualDownload();
    }
  }, [
    resolvedDownloadUrl,
    releaseInfo,
    isNative,
    openManualDownload,
    setInstallerNotice,
    setDownloadState,
    installDownloadedUpdate,
  ]);

  const cancelInAppDownload = useCallback(async () => {
    if (!isNative) return;
    autoInstallArmed = false;
    setInstallerNotice(null);
    try {
      await AppUpdateNative.cancelDownload();
      await syncNativeStatuses();
    } catch {
      // Ignore
    }
  }, [isNative, setInstallerNotice, syncNativeStatuses]);

  const closeUpdateDialog = useCallback(() => {
    if (isForceUpdate) return;
    closeUpdateDialogStore(releaseInfo?.versionCode);
  }, [isForceUpdate, closeUpdateDialogStore, releaseInfo?.versionCode]);

  const isUpdateDialogOpen = Boolean(
    hasNativeUpdate &&
      (isForceUpdate ||
        manualDialogOpen ||
        dismissedForVersion !== releaseInfo?.versionCode),
  );

  const effectiveDownloadState =
    hasNativeUpdate &&
    (!releaseInfo?.versionCode ||
      downloadState.versionCode === 0 ||
      downloadState.versionCode === releaseInfo.versionCode)
      ? downloadState
      : INITIAL_DOWNLOAD_STATE;

  return {
    isNative,
    installedVersion,
    installedBuild,
    releaseInfo,
    isLoading,
    resolvedDownloadUrl,
    githubManualUrl: manualDownloadUrl,
    hasNativeUpdate,
    isForceUpdate,
    downloadState: effectiveDownloadState,
    otaState,
    isOtaStagedReady: isOtaStagedPendingApply,
    installerNotice,
    isUpdateDialogOpen,
    openUpdateDialog,
    closeUpdateDialog,
    startInAppDownload,
    cancelInAppDownload,
    installDownloadedUpdate,
    applyStagedOtaNow,
    openManualDownload,
    openDownload: startInAppDownload,
    refetch,
  };
}
