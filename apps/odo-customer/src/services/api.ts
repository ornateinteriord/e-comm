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
const rawGateway = (import.meta.env.VITE_API_GATEWAY_URL || (isNative ? PROD_API_GATEWAY : '')).trim().replace(/\/+$/, '');
export const API_BASE_URL = rawGateway ? `${rawGateway}/api/v1` : '/api/v1';

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
  timeout: 20000,
});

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
  (err) => {
    if (err?.response?.status === 401 && useAuthStore.getState().accessToken) {
      const path = String(err?.config?.url || '');
      if (!path.includes('/login') && !path.includes('/register')) {
        useAuthStore.getState().clearAuth();
      }
    }
    return Promise.reject(err);
  },
);

export function getApiErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const ax = err as { response?: { data?: { error?: { message?: string }; message?: string } }; message?: string };
  return ax?.response?.data?.error?.message || ax?.response?.data?.message || ax?.message || fallback;
}
