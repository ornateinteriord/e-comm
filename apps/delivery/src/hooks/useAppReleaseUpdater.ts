import { useCallback, useEffect, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import type { DeliveryAppReleaseInfo } from '@ornate/types';
import {
  useDeliveryAppReleaseStore,
  type ApkDownloadState,
} from '../store/appRelease.store';

export type { ApkDownloadState };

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
  addListener(
    eventName: 'apkDownloadProgress',
    listenerFunc: (state: ApkDownloadState) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

const AppUpdateNative = registerPlugin<AppUpdateNativePlugin>('AppUpdate');

let nativeListenersAttached = false;
let prevGlobalStatus: ApkDownloadState['status'] = 'idle';
let autoInstallArmed = false;

function resolveBackendDownloadUrl(release?: DeliveryAppReleaseInfo | null): string {
  if (release?.apkUrl) {
    return release.apkUrl;
  }
  if (release?.playStoreUrl) {
    return release.playStoreUrl;
  }
  return '';
}

function deriveGitHubReleasePageUrl(apkUrl: string): string {
  const match = apkUrl.match(
    /^(https:\/\/github\.com\/[^/]+\/[^/]+)\/releases\/download\/([^/]+)\//i,
  );
  if (match) {
    return `${match[1]}/releases/tag/${match[2]}`;
  }
  return apkUrl;
}

export function useAppReleaseUpdater() {
  const isNative = Capacitor.isNativePlatform();
  const [installedBuild, setInstalledBuild] = useState<number>(103);
  const [installedVersion, setInstalledVersion] = useState<string>('1.0.3');

  const releaseInfo = useDeliveryAppReleaseStore((s) => s.releaseInfo);
  const isLoading = useDeliveryAppReleaseStore((s) => s.isLoading);
  const downloadState = useDeliveryAppReleaseStore((s) => s.downloadState);
  const installerNotice = useDeliveryAppReleaseStore((s) => s.installerNotice);
  const manualDialogOpen = useDeliveryAppReleaseStore((s) => s.manualDialogOpen);
  const dismissedForVersion = useDeliveryAppReleaseStore((s) => s.dismissedForVersion);
  const fetchReleaseOnce = useDeliveryAppReleaseStore((s) => s.fetchReleaseOnce);
  const refetch = useDeliveryAppReleaseStore((s) => s.refreshRelease);
  const setDownloadState = useDeliveryAppReleaseStore((s) => s.setDownloadState);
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
        setInstalledVersion(info.version || '1.0.3');
        const parsedBuild = Number(info.build);
        if (!Number.isNaN(parsedBuild) && parsedBuild > 0) {
          setInstalledBuild(parsedBuild);
        }
      })
      .catch(() => undefined);
  }, [isNative]);

  const resolvedDownloadUrl = resolveBackendDownloadUrl(releaseInfo);
  const githubManualUrl = resolvedDownloadUrl
    ? deriveGitHubReleasePageUrl(resolvedDownloadUrl)
    : '';
  const hasNativeUpdate = Boolean(
    isNative &&
      releaseInfo?.isConfigured &&
      releaseInfo.versionCode > installedBuild &&
      resolvedDownloadUrl,
  );
  const isForceUpdate = Boolean(
    hasNativeUpdate &&
      releaseInfo &&
      (releaseInfo.forceUpdate || installedBuild < releaseInfo.minSupportedVersionCode),
  );

  const syncNativeDownloadStatus = useCallback(async () => {
    if (!isNative) return;
    try {
      const targetCode = useDeliveryAppReleaseStore.getState().releaseInfo?.versionCode || 0;
      const next = await AppUpdateNative.getDownloadStatus({ versionCode: targetCode });
      prevGlobalStatus = next.status;
      setDownloadState(next);
    } catch {
      // Ignore on web or older native shells without AppUpdatePlugin
    }
  }, [isNative, setDownloadState]);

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
        await syncNativeDownloadStatus();
        return false;
      }
      if (res.error) {
        setInstallerNotice(res.error);
        await syncNativeDownloadStatus();
        return false;
      }
      return Boolean(res.started);
    } catch {
      setInstallerNotice('Could not launch Android package installer. Try Manual Download via GitHub.');
      return false;
    }
  }, [isNative, setInstallerNotice, syncNativeDownloadStatus]);

  useEffect(() => {
    if (!isNative) return;
    void syncNativeDownloadStatus();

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

    App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void syncNativeDownloadStatus();
      }
    }).catch(() => undefined);
  }, [isNative, syncNativeDownloadStatus, releaseInfo?.versionCode]);

  const openManualDownload = useCallback(async () => {
    const url = githubManualUrl || resolvedDownloadUrl;
    if (!url) return false;
    if (isNative) {
      await Browser.open({ url });
      return true;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  }, [githubManualUrl, resolvedDownloadUrl, isNative]);

  const startInAppDownload = useCallback(async () => {
    if (!resolvedDownloadUrl || !releaseInfo) return false;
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
        apkUrl: releaseInfo.apkUrl || resolvedDownloadUrl,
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
      await syncNativeDownloadStatus();
    } catch {
      // Ignore
    }
  }, [isNative, setInstallerNotice, syncNativeDownloadStatus]);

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

  return {
    isNative,
    installedVersion,
    installedBuild,
    releaseInfo,
    isLoading,
    resolvedDownloadUrl,
    githubManualUrl,
    hasNativeUpdate,
    isForceUpdate,
    downloadState,
    installerNotice,
    isUpdateDialogOpen,
    openUpdateDialog,
    closeUpdateDialog,
    startInAppDownload,
    cancelInAppDownload,
    installDownloadedUpdate,
    openManualDownload,
    openDownload: startInAppDownload,
    refetch,
  };
}
