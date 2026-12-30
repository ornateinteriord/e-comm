import axios from 'axios';
import { useAuthStore } from '@/store/useAuthStore';

const rawApiBase = (import.meta.env.VITE_PAYZO_API_URL || '').trim().replace(/\/+$/, '');
export const PAYZO_API_BASE = rawApiBase ? `${rawApiBase}/api/payzo` : '/api/payzo';

export const httpClient = axios.create({
  baseURL: PAYZO_API_BASE,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
  timeout: 30_000,
});

let isRefreshing = false;
let refreshQueue: Array<{ resolve: (token: string) => void; reject: (err: unknown) => void }> = [];

httpClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

httpClient.interceptors.response.use(
  (res) => res,
  async (err) => {
    const originalRequest = err?.config;
    const url = String(originalRequest?.url || '');
    const isAuthRoute =
      url.includes('/auth/login') || url.includes('/auth/register') || url.includes('/auth/refresh');

    if (
      err?.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthRoute &&
      useAuthStore.getState().accessToken
    ) {
      originalRequest._retry = true;
      if (isRefreshing) {
        return new Promise<string>((resolve, reject) => {
          refreshQueue.push({ resolve, reject });
        }).then((token) => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return httpClient(originalRequest);
        });
      }

      isRefreshing = true;
      try {
        const storedRefresh = useAuthStore.getState().refreshToken;
        if (!storedRefresh) throw new Error('No refresh token');
        const { data } = await axios.post(
          `${PAYZO_API_BASE}/auth/refresh`,
          { refreshToken: storedRefresh },
          { headers: { 'Content-Type': 'application/json' } },
        );
        const nextAccess: string | undefined = data?.data?.accessToken;
        const nextRefresh: string | undefined = data?.data?.refreshToken;
        if (!nextAccess) throw new Error('Refresh returned no accessToken');
        useAuthStore.getState().setTokens(nextAccess, nextRefresh);
        refreshQueue.forEach((p) => p.resolve(nextAccess));
        refreshQueue = [];
        originalRequest.headers.Authorization = `Bearer ${nextAccess}`;
        return httpClient(originalRequest);
      } catch (refreshErr) {
        useAuthStore.getState().clearAuth();
        refreshQueue.forEach((p) => p.reject(refreshErr));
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
  const ax = err as {
    response?: { data?: { error?: { message?: string }; message?: string } };
    message?: string;
  };
  return ax?.response?.data?.error?.message || ax?.response?.data?.message || ax?.message || fallback;
}
