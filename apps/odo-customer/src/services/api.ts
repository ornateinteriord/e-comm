import axios from 'axios';
import { Capacitor } from '@capacitor/core';
import { useAuthStore } from '@/store/useAuthStore';

const PROD_API_GATEWAY = 'https://api-geteway.vercel.app';
const isNative = (() => {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
})();
const rawGateway = (import.meta.env.VITE_API_GATEWAY_URL || (isNative ? PROD_API_GATEWAY : ''))
  .trim()
  .replace(/\/+$/, '');
export const API_BASE_URL = rawGateway ? `${rawGateway}/api/v1` : '/api/v1';

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
  timeout: 25000,
});

let isRefreshing = false;
let refreshQueue: Array<{ resolve: (token: string) => void; reject: (err: unknown) => void }> = [];

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const originalRequest = err?.config;
    const path = String(originalRequest?.url || '');
    const isAuthEndpoint =
      path.includes('/login') || path.includes('/register') || path.includes('/refresh');

    if (
      err?.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthEndpoint &&
      useAuthStore.getState().accessToken
    ) {
      originalRequest._retry = true;
      if (isRefreshing) {
        return new Promise<string>((resolve, reject) => {
          refreshQueue.push({ resolve, reject });
        }).then((token) => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return api(originalRequest);
        });
      }

      isRefreshing = true;
      try {
        const storedRefresh = useAuthStore.getState().refreshToken;
        if (!storedRefresh) throw new Error('No refresh token');
        const { data } = await axios.post(
          `${API_BASE_URL}/odotaxi/auth/refresh`,
          { refreshToken: storedRefresh },
          {
            withCredentials: true,
            headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
          },
        );
        const nextToken: string = data?.data?.accessToken;
        const nextRefresh: string | undefined = data?.data?.refreshToken;
        if (!nextToken) throw new Error('Refresh returned no accessToken');
        useAuthStore.getState().setTokens(nextToken, nextRefresh);
        refreshQueue.forEach(({ resolve }) => resolve(nextToken));
        refreshQueue = [];
        originalRequest.headers.Authorization = `Bearer ${nextToken}`;
        return api(originalRequest);
      } catch (refreshErr: any) {
        useAuthStore.getState().clearAuth();
        refreshQueue.forEach(({ reject }) => reject(refreshErr));
        refreshQueue = [];
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }
    return Promise.reject(err);
  },
);

export function getApiErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const ax = err as { response?: { data?: { error?: { message?: string }; message?: string } }; message?: string };
  return ax?.response?.data?.error?.message || ax?.response?.data?.message || ax?.message || fallback;
}
