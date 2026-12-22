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
    'X-Client-Type': 'delivery',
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
    const errorCode = err?.response?.data?.error?.code;

    if (
      err?.response?.status === 401 &&
      errorCode === 'SESSION_REVOKED' &&
      !path.includes('/logout')
    ) {
      useAuthStore.getState().clearAuth();
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.href = '/login?reason=session_revoked';
      }
      return Promise.reject(err);
    }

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
        const { data } = await axios.post(
          `${API_BASE_URL}/delivery/refresh`,
          storedRefresh ? { refreshToken: storedRefresh } : {},
          {
            withCredentials: true,
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'XMLHttpRequest',
              'X-Client-Type': 'delivery',
            },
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
        const status = refreshErr?.response?.status;
        if (status === 401 || status === 403 || !useAuthStore.getState().refreshToken) {
          useAuthStore.getState().clearAuth();
          if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
            window.location.href = '/login';
          }
        }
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
