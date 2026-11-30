import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import type { DeliveryAppReleaseInfo } from '@ornate/types';
import { useDeliveryAppReleaseStore } from '../store/appRelease.store';

function resolveBackendDownloadUrl(release?: DeliveryAppReleaseInfo | null): string {
  if (release?.apkUrl) {
    return release.apkUrl;
  }
  if (release?.playStoreUrl) {
    return release.playStoreUrl;
  }
  return '';
}

export function useAppReleaseUpdater() {
  const isNative = Capacitor.isNativePlatform();
  const [installedBuild, setInstalledBuild] = useState<number>(102);
  const [installedVersion, setInstalledVersion] = useState<string>('1.0.2');

  const releaseInfo = useDeliveryAppReleaseStore((s) => s.releaseInfo);
  const isLoading = useDeliveryAppReleaseStore((s) => s.isLoading);
  const fetchReleaseOnce = useDeliveryAppReleaseStore((s) => s.fetchReleaseOnce);
  const refetch = useDeliveryAppReleaseStore((s) => s.refreshRelease);

  useEffect(() => {
    void fetchReleaseOnce();
  }, [fetchReleaseOnce]);

  useEffect(() => {
    if (!isNative) return;
    App.getInfo()
      .then((info) => {
        setInstalledVersion(info.version || '1.0.1');
        const parsedBuild = Number(info.build);
        if (!Number.isNaN(parsedBuild) && parsedBuild > 0) {
          setInstalledBuild(parsedBuild);
        }
      })
      .catch(() => undefined);
  }, [isNative]);

  const resolvedDownloadUrl = resolveBackendDownloadUrl(releaseInfo);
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

  const openDownload = async () => {
    if (!resolvedDownloadUrl) return false;
    if (isNative) {
      await Browser.open({ url: resolvedDownloadUrl });
      return true;
    }
    window.open(resolvedDownloadUrl, '_blank', 'noopener,noreferrer');
    return true;
  };

  return {
    isNative,
    installedVersion,
    installedBuild,
    releaseInfo,
    isLoading,
    resolvedDownloadUrl,
    hasNativeUpdate,
    isForceUpdate,
    openDownload,
    refetch,
  };
}
