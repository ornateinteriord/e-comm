import { create } from 'zustand';
import type { DeliveryAppReleaseInfo } from '@ornate/types';
import api from '../api/client';

export interface ApkDownloadState {
  status: 'idle' | 'downloading' | 'ready' | 'error';
  versionCode: number;
  versionName: string;
  bytesDownloaded: number;
  totalBytes: number;
  percent: number;
  ready: boolean;
  canInstallPackages: boolean;
  error: string;
}

export interface OtaBundleState {
  status: 'idle' | 'downloading' | 'staged' | 'incompatible' | 'error';
  activeWebBuild: number;
  activeWebVersion: string;
  stagedWebBuild: number;
  stagedWebVersion: string;
  failedWebBuild: number;
  installedApkVersionCode: number;
  hasCustomServerPath: boolean;
  error: string;
}

export const INITIAL_DOWNLOAD_STATE: ApkDownloadState = {
  status: 'idle',
  versionCode: 0,
  versionName: '',
  bytesDownloaded: 0,
  totalBytes: 0,
  percent: 0,
  ready: false,
  canInstallPackages: true,
  error: '',
};

export const INITIAL_OTA_STATE: OtaBundleState = {
  status: 'idle',
  activeWebBuild: 0,
  activeWebVersion: '',
  stagedWebBuild: 0,
  stagedWebVersion: '',
  failedWebBuild: 0,
  installedApkVersionCode: 0,
  hasCustomServerPath: false,
  error: '',
};

interface DeliveryAppReleaseState {
  releaseInfo: DeliveryAppReleaseInfo | null;
  isLoading: boolean;
  hasFetched: boolean;
  downloadState: ApkDownloadState;
  otaState: OtaBundleState;
  installerNotice: string | null;
  manualDialogOpen: boolean;
  dismissedForVersion: number | null;
  fetchReleaseOnce: () => Promise<DeliveryAppReleaseInfo | null>;
  refreshRelease: () => Promise<DeliveryAppReleaseInfo | null>;
  setDownloadState: (state: ApkDownloadState) => void;
  setOtaState: (state: OtaBundleState) => void;
  setInstallerNotice: (notice: string | null) => void;
  openUpdateDialog: () => void;
  closeUpdateDialog: (versionCode?: number) => void;
}

let inflightFetch: Promise<DeliveryAppReleaseInfo | null> | null = null;

async function requestRelease(): Promise<DeliveryAppReleaseInfo | null> {
  const resp = await api.get('/delivery/app-release');
  return (resp.data?.data as DeliveryAppReleaseInfo) ?? null;
}

export const useDeliveryAppReleaseStore = create<DeliveryAppReleaseState>((set, get) => ({
  releaseInfo: null,
  isLoading: false,
  hasFetched: false,
  downloadState: INITIAL_DOWNLOAD_STATE,
  otaState: INITIAL_OTA_STATE,
  installerNotice: null,
  manualDialogOpen: false,
  dismissedForVersion: null,
  fetchReleaseOnce: async () => {
    if (get().hasFetched) {
      return get().releaseInfo;
    }
    if (inflightFetch) {
      return inflightFetch;
    }

    set({ isLoading: true });
    inflightFetch = requestRelease()
      .then((info) => {
        set({ releaseInfo: info, isLoading: false, hasFetched: true });
        return info;
      })
      .catch(() => {
        set({ isLoading: false, hasFetched: true });
        return null;
      })
      .finally(() => {
        inflightFetch = null;
      });

    return inflightFetch;
  },
  refreshRelease: async () => {
    set({ isLoading: true });
    try {
      const info = await requestRelease();
      set({ releaseInfo: info, isLoading: false, hasFetched: true });
      return info;
    } catch {
      set({ isLoading: false, hasFetched: true });
      return get().releaseInfo;
    }
  },
  setDownloadState: (downloadState) => set({ downloadState }),
  setOtaState: (otaState) => set({ otaState }),
  setInstallerNotice: (installerNotice) => set({ installerNotice }),
  openUpdateDialog: () => set({ manualDialogOpen: true, dismissedForVersion: null }),
  closeUpdateDialog: (versionCode) =>
    set((s) => ({
      manualDialogOpen: false,
      dismissedForVersion: versionCode ?? s.releaseInfo?.versionCode ?? s.dismissedForVersion,
    })),
}));
