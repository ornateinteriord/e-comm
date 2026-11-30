import axios from 'axios';
import { create } from 'zustand';
import type { DeliveryAppReleaseInfo } from '@ornate/types';

const API_BASE = import.meta.env.VITE_API_GATEWAY_URL
  ? `${import.meta.env.VITE_API_GATEWAY_URL.replace(/\/+$/, '')}/api/v1`
  : '/api/v1';

interface AppReleaseState {
  releaseInfo: DeliveryAppReleaseInfo | null;
  isLoading: boolean;
  hasFetched: boolean;
  fetchReleaseOnce: () => Promise<DeliveryAppReleaseInfo | null>;
}

let inflightFetch: Promise<DeliveryAppReleaseInfo | null> | null = null;

export const useAppReleaseStore = create<AppReleaseState>((set, get) => ({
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
    inflightFetch = axios
      .get(`${API_BASE}/delivery/app-release`, {
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        timeout: 15000,
      })
      .then((resp) => {
        const info = (resp.data?.data as DeliveryAppReleaseInfo) ?? null;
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
}));
