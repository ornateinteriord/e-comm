import { create } from 'zustand';
import type { DeliveryAppReleaseInfo } from '@ornate/types';
import api from '../api/client';

interface DeliveryAppReleaseState {
  releaseInfo: DeliveryAppReleaseInfo | null;
  isLoading: boolean;
  hasFetched: boolean;
  fetchReleaseOnce: () => Promise<DeliveryAppReleaseInfo | null>;
  refreshRelease: () => Promise<DeliveryAppReleaseInfo | null>;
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
}));
